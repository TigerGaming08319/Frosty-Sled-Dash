import math
import os
import bpy
import bmesh
from mathutils import Vector, Euler

OUT_DIR = "/workspace/assets/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(
    name,
    base_color,
    roughness=0.68,
    metallic=0.0,
    emission_color=None,
    emission_strength=0.0,
    coat_weight=0.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
    if emission_color is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    mat["rgb"] = list(base_color)
    vcol = nodes.new(type="ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def add_uv_and_ao(obj, top_bright=1.08, bottom_dark=0.58, color_jitter=(1.0, 1.0, 1.0)):
    mesh = obj.data
    if not isinstance(mesh, bpy.types.Mesh):
        return
    zs = [v.co.z for v in mesh.vertices]
    if not zs:
        return
    min_z, max_z = min(zs), max(zs)
    span = max(max_z - min_z, 1e-4)

    rgb = (1.0, 1.0, 1.0)
    if obj.data.materials and obj.data.materials[0] is not None and "rgb" in obj.data.materials[0]:
        rgb = tuple(obj.data.materials[0]["rgb"])

    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    color_layer = bm.loops.layers.color.get("Col") or bm.loops.layers.color.new("Col")

    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * 0.35 + 0.5, co.y * 0.35 + 0.5)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y * 0.35 + 0.5, co.z * 0.35 + 0.5)
            else:
                loop[uv_layer].uv = (co.x * 0.35 + 0.5, co.z * 0.35 + 0.5)

            t = (co.z - min_z) / span
            up_dot = max(0.0, n.z) * 0.14
            shade = bottom_dark + (top_bright - bottom_dark) * (t ** 0.7) + up_dot
            shade = max(0.42, min(1.12, shade))
            loop[color_layer] = (
                min(1.0, rgb[0] * shade * color_jitter[0]),
                min(1.0, rgb[1] * shade * color_jitter[1]),
                min(1.0, rgb[2] * shade * color_jitter[2]),
                1.0,
            )

    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = False


def create_empty(name, loc=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    if parent:
        obj.parent = parent
    return obj


def create_box(
    name,
    size,
    loc=(0, 0, 0),
    rot=(0, 0, 0),
    bevel=0.025,
    mat=None,
    parent=None,
    jitter=(1.0, 1.0, 1.0),
):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=2,
            affect="EDGES",
            clamp_overlap=True,
        )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    add_uv_and_ao(obj, color_jitter=jitter)
    if parent:
        obj.parent = parent
    return obj


def create_beam_between(name, p1, p2, thickness, mat, parent=None, bevel=0.015):
    v1 = Vector(p1)
    v2 = Vector(p2)
    diff = v2 - v1
    length = diff.length
    if length < 1e-4:
        return None
    mid = (v1 + v2) * 0.5
    rot_quat = diff.normalized().to_track_quat("Z", "Y")
    return create_box(
        name,
        (thickness, thickness, length),
        loc=mid,
        rot=rot_quat.to_euler(),
        bevel=bevel,
        mat=mat,
        parent=parent,
    )


def create_chevron(name, y_center, z_center, pitch_rad, width, depth, thickness, mat, parent):
    """Build a crisp painted V-chevron pointing toward +Y (downhill takeoff lip in Blender)."""
    bm = bmesh.new()
    half_w = width * 0.5
    arm_w = depth * 0.55
    tip_y = depth * 0.58
    tail_y = -depth * 0.42
    inner_tip_y = tip_y - arm_w
    inner_tail_y = tail_y - arm_w * 0.85

    # 2D polygon for V-chevron in XY plane
    pts = [
        (0.0, tip_y),
        (half_w, tail_y),
        (half_w, inner_tail_y),
        (0.0, inner_tip_y),
        (-half_w, inner_tail_y),
        (-half_w, tail_y),
    ]
    bottom_verts = [bm.verts.new((px, py, -thickness * 0.5)) for px, py in pts]
    top_verts = [bm.verts.new((px, py, thickness * 0.5)) for px, py in pts]

    # Split into left and right quads so faces are convex and clean
    # Left arm: 0, 5, 4, 3; Right arm: 0, 3, 2, 1
    bm.faces.new((top_verts[0], top_verts[5], top_verts[4], top_verts[3]))
    bm.faces.new((top_verts[0], top_verts[3], top_verts[2], top_verts[1]))
    bm.faces.new((bottom_verts[0], bottom_verts[3], bottom_verts[4], bottom_verts[5]))
    bm.faces.new((bottom_verts[0], bottom_verts[1], bottom_verts[2], bottom_verts[3]))

    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bottom_verts[i], bottom_verts[j], top_verts[j], top_verts[i]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = (0.0, y_center, z_center)
    obj.rotation_euler = (pitch_rad, 0.0, 0.0)
    obj.data.materials.append(mat)
    add_uv_and_ao(obj, top_bright=1.1, bottom_dark=0.85)
    obj.parent = parent
    return obj


def ramp_height(u, peak_h):
    return peak_h * (max(0.0, min(1.0, u)) ** 1.52)


def ramp_slope_angle(u, ramp_len, peak_h):
    # dz/dy = (peak_h * 1.52 * u^0.52) / ramp_len
    dz_dy = (peak_h * 1.52 * (max(0.005, u) ** 0.52)) / ramp_len
    return math.atan(dz_dy)


def build_wooden_ski_jump():
    clear_scene()

    # Palette: rich weathered alpine timber, dark trestle beams, painted amber/crimson stunt chevrons, frost dust
    wood_plank_a = make_mat("WeatheredCedarA", (0.48, 0.30, 0.17), roughness=0.78)
    wood_plank_b = make_mat("WeatheredCedarB", (0.40, 0.25, 0.14), roughness=0.82)
    wood_beam = make_mat("TimberTrestle", (0.28, 0.17, 0.10), roughness=0.84)
    steel_bracket = make_mat("SteelBracket", (0.22, 0.25, 0.30), roughness=0.38, metallic=0.82)
    chevron_gold = make_mat(
        "ChevronGold",
        (1.0, 0.78, 0.12),
        roughness=0.28,
        metallic=0.18,
        emission_color=(1.0, 0.68, 0.06),
        emission_strength=0.95,
    )
    chevron_orange = make_mat(
        "ChevronOrange",
        (0.98, 0.36, 0.10),
        roughness=0.32,
        metallic=0.12,
        emission_color=(0.98, 0.30, 0.05),
        emission_strength=0.65,
    )
    beacon_glow = make_mat(
        "StuntBeaconGlow",
        (1.0, 0.86, 0.22),
        roughness=0.18,
        metallic=0.2,
        emission_color=(1.0, 0.76, 0.10),
        emission_strength=1.9,
    )
    snow_trim = make_mat("FrostSnowDust", (0.90, 0.95, 1.0), roughness=0.55)

    # Coordinate convention: Blender +Y maps to Three.js -Z (downhill takeoff lip).
    # Ramp spans y in [-4.5, +4.5] (length 9.0m), width 5.2m (x in [-2.6, +2.6]), peak height 2.85m
    ramp_len = 9.0
    half_l = ramp_len * 0.5
    deck_w = 5.1
    half_w = deck_w * 0.5
    peak_h = 2.85

    root = create_empty("WoodenSkiJumpRoot", (0, 0, 0))

    # 1. Curved Weathered Timber Deck Planks (22 individual cross-planks with subtle weathering variation)
    num_planks = 22
    plank_depth = (ramp_len / num_planks) * 0.94
    plank_thick = 0.14
    for i in range(num_planks):
        u = (i + 0.5) / num_planks
        y = -half_l + u * ramp_len
        z = ramp_height(u, peak_h)
        pitch = ramp_slope_angle(u, ramp_len, peak_h)
        mat = wood_plank_a if i % 2 == 0 else wood_plank_b
        # Slight per-plank weathered luminance variation
        v = 0.92 + ((i * 37) % 11) * 0.016
        create_box(
            f"DeckPlank_{i:02d}",
            (deck_w, plank_depth, plank_thick),
            loc=(0.0, y, z + 0.05),
            rot=(pitch, 0.0, 0.0),
            bevel=0.018,
            mat=mat,
            parent=root,
            jitter=(v, v * 0.98, v * 0.95),
        )

    # 2. Longitudinal Under-Deck Timber Stringers (4 heavy curved ribs following the deck)
    stringer_xs = [-half_w + 0.22, -half_w * 0.34, half_w * 0.34, half_w - 0.22]
    num_segs = 10
    for sx_idx, sx in enumerate(stringer_xs):
        for s in range(num_segs):
            u0 = s / num_segs
            u1 = (s + 1) / num_segs
            p0 = (sx, -half_l + u0 * ramp_len, max(0.08, ramp_height(u0, peak_h) - 0.10))
            p1 = (sx, -half_l + u1 * ramp_len, max(0.08, ramp_height(u1, peak_h) - 0.10))
            create_beam_between(f"Stringer_{sx_idx}_{s}", p0, p1, 0.20, wood_beam, parent=root)

    # 3. Heavy Side Curb Rails & Guard Timbers along both outer edges
    for side_idx, side in enumerate((-1, 1)):
        rx = side * (half_w + 0.14)
        for s in range(num_segs):
            u0 = s / num_segs
            u1 = (s + 1) / num_segs
            p0 = (rx, -half_l + u0 * ramp_len, ramp_height(u0, peak_h) + 0.20)
            p1 = (rx, -half_l + u1 * ramp_len, ramp_height(u1, peak_h) + 0.20)
            create_beam_between(f"SideCurb_{side_idx}_{s}", p0, p1, 0.24, wood_beam, parent=root, bevel=0.025)

            # Bright stunt-orange safety stripe on outer side curb
            if s % 2 == 1:
                um = (u0 + u1) * 0.5
                ym = -half_l + um * ramp_len
                zm = ramp_height(um, peak_h) + 0.33
                pm = ramp_slope_angle(um, ramp_len, peak_h)
                create_box(
                    f"CurbAccent_{side_idx}_{s}",
                    (0.26, ramp_len / num_segs * 0.72, 0.06),
                    loc=(rx, ym, zm),
                    rot=(pm, 0.0, 0.0),
                    bevel=0.01,
                    mat=chevron_orange if s % 4 == 1 else chevron_gold,
                    parent=root,
                )

    # 4. Massive Trestle Support Frame (Vertical Posts, Horizontal Crossbars & Diagonal X-Bracing)
    post_us = [0.36, 0.58, 0.78, 0.96]
    post_xs = [-half_w + 0.12, 0.0, half_w - 0.12]
    for pi, u in enumerate(post_us):
        py = -half_l + u * ramp_len
        ph = ramp_height(u, peak_h) - 0.06
        if ph < 0.35:
            continue

        # Vertical timber posts
        for xi, px in enumerate(post_xs):
            # Center post only on taller rear bays
            if xi == 1 and pi < 2:
                continue
            create_box(
                f"TrestlePost_{pi}_{xi}",
                (0.26, 0.26, ph),
                loc=(px, py, ph * 0.5),
                bevel=0.02,
                mat=wood_beam,
                parent=root,
            )
            # Steel base collar & top bracket
            create_box(
                f"SteelFoot_{pi}_{xi}",
                (0.32, 0.32, 0.14),
                loc=(px, py, 0.07),
                bevel=0.012,
                mat=steel_bracket,
                parent=root,
            )

        # Horizontal tie-beam across width at mid-height & top
        create_box(
            f"CrossTieTop_{pi}",
            (deck_w + 0.16, 0.22, 0.22),
            loc=(0.0, py, max(0.22, ph - 0.12)),
            bevel=0.015,
            mat=wood_beam,
            parent=root,
        )
        if ph > 1.35:
            mid_z = ph * 0.45
            create_box(
                f"CrossTieMid_{pi}",
                (deck_w + 0.10, 0.18, 0.18),
                loc=(0.0, py, mid_z),
                bevel=0.015,
                mat=wood_beam,
                parent=root,
            )
            # Rear X-brace on the tallest bay (pi == 3)
            if pi == len(post_us) - 1:
                create_beam_between(
                    "RearXBraceA",
                    (-half_w + 0.15, py, 0.15),
                    (half_w - 0.15, py, ph - 0.15),
                    0.15,
                    wood_beam,
                    parent=root,
                )
                create_beam_between(
                    "RearXBraceB",
                    (half_w - 0.15, py, 0.15),
                    (-half_w + 0.15, py, ph - 0.15),
                    0.15,
                    wood_beam,
                    parent=root,
                )

    # Side diagonal trestle struts between consecutive post bays
    for side_idx, side in enumerate((-1, 1)):
        sx = side * (half_w - 0.12)
        for pi in range(len(post_us) - 1):
            u0 = post_us[pi]
            u1 = post_us[pi + 1]
            y0 = -half_l + u0 * ramp_len
            y1 = -half_l + u1 * ramp_len
            h0 = ramp_height(u0, peak_h) - 0.15
            h1 = ramp_height(u1, peak_h) - 0.15
            create_beam_between(
                f"SideDiagA_{side_idx}_{pi}",
                (sx, y0, 0.18),
                (sx, y1, h1 * 0.86),
                0.15,
                wood_beam,
                parent=root,
            )
            create_beam_between(
                f"SideDiagB_{side_idx}_{pi}",
                (sx, y0, h0 * 0.85),
                (sx, y1, 0.18),
                0.15,
                wood_beam,
                parent=root,
            )

    # 5. Painted Chevron & Stunt-Zone Markers on the Timber Deck
    chevron_specs = [
        (0.24, 2.35, 1.05, chevron_orange),
        (0.48, 2.75, 1.20, chevron_gold),
        (0.72, 3.15, 1.32, chevron_orange),
        (0.90, 3.55, 1.38, chevron_gold),
    ]
    for ci, (cu, cw, cd, cmat) in enumerate(chevron_specs):
        cy = -half_l + cu * ramp_len
        cz = ramp_height(cu, peak_h) + 0.14
        cpitch = ramp_slope_angle(cu, ramp_len, peak_h)
        create_chevron(f"StuntChevron_{ci}", cy, cz, cpitch, cw, cd, 0.055, cmat, parent=root)

    # 6. Twin Tall Stunt-Zone Launch Pylons & Glowing Amber Beacons at the Takeoff Lip
    lip_y = half_l - 0.20
    lip_z = ramp_height(0.98, peak_h)
    for side_idx, side in enumerate((-1, 1)):
        px = side * (half_w + 0.34)
        # Tall wooden/steel launch tower post rising above the lip
        create_box(
            f"LaunchTower_{side_idx}",
            (0.24, 0.24, lip_z + 1.85),
            loc=(px, lip_y, (lip_z + 1.85) * 0.5),
            bevel=0.02,
            mat=wood_beam,
            parent=root,
        )
        # Diagonal side outrigger buttress
        create_beam_between(
            f"LaunchButtress_{side_idx}",
            (px + side * 0.72, lip_y - 0.2, 0.08),
            (px, lip_y, lip_z + 0.4),
            0.16,
            wood_beam,
            parent=root,
        )
        # Painted stunt banner board mounted near top of pylon
        create_box(
            f"StuntSign_{side_idx}",
            (0.14, 0.68, 0.92),
            loc=(px + side * 0.08, lip_y, lip_z + 1.15),
            bevel=0.02,
            mat=chevron_orange,
            parent=root,
        )
        # Glowing golden stunt-zone beacon cube at peak
        create_box(
            f"StuntBeacon_{side_idx}",
            (0.36, 0.36, 0.36),
            loc=(px, lip_y, lip_z + 1.98),
            rot=(0.0, 0.0, math.pi / 4),
            bevel=0.04,
            mat=beacon_glow,
            parent=root,
        )

    # 7. Packed Snow Entry Lip so the wooden ramp blends seamlessly into the snowy slope
    create_box(
        "SnowEntryLip",
        (deck_w + 0.4, 0.85, 0.14),
        loc=(0.0, -half_l - 0.25, 0.05),
        rot=(0.14, 0.0, 0.0),
        bevel=0.04,
        mat=snow_trim,
        parent=root,
    )

    # Merge static meshes sharing the same material to keep runtime draw calls & GLB size lean
    bpy.context.view_layer.update()
    mat_groups = {}
    for o in list(bpy.context.scene.objects):
        if o.type == "MESH" and o.data.materials:
            mname = o.data.materials[0].name
            mat_groups.setdefault(mname, []).append(o)

    for mname, objs in mat_groups.items():
        if len(objs) <= 1:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        objs[0].name = f"SkiJump_{mname}"

    # Ground min_z = 0 and export compact GLB
    bpy.context.view_layer.update()
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    min_z = float("inf")
    for o in meshes:
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            if wc.z < min_z:
                min_z = wc.z
    if math.isfinite(min_z) and abs(min_z) > 1e-5:
        for o in bpy.context.scene.objects:
            if o.parent is None:
                o.location.z -= min_z
        bpy.context.view_layer.update()

    filepath = os.path.join(OUT_DIR, "wooden_ski_jump.glb")
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_lights=False,
        export_cameras=False,
        export_image_format="AUTO",
        export_image_quality=85,
        export_yup=True,
    )
    print(f"Exported {filepath}")


if __name__ == "__main__":
    build_wooden_ski_jump()
