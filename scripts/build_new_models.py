import math
import os
import bpy
import bmesh
from mathutils import Vector

OUT_DIR = "/workspace/assets/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(
    name,
    base_color,
    roughness=0.5,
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


def add_uv_and_ao(obj, top_bright=1.06, bottom_dark=0.64):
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
                loop[uv_layer].uv = (co.x * 0.5 + 0.5, co.y * 0.5 + 0.5)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y * 0.5 + 0.5, co.z * 0.5 + 0.5)
            else:
                loop[uv_layer].uv = (co.x * 0.5 + 0.5, co.z * 0.5 + 0.5)

            t = (co.z - min_z) / span
            up_dot = max(0.0, n.z) * 0.14
            shade = bottom_dark + (top_bright - bottom_dark) * (t ** 0.72) + up_dot
            shade = max(0.45, min(1.05, shade))
            loop[color_layer] = (
                min(1.0, rgb[0] * shade),
                min(1.0, rgb[1] * shade),
                min(1.0, rgb[2] * shade),
                1.0,
            )

    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True


def finalize_and_export(filename):
    bpy.context.view_layer.update()
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    min_z = float("inf")
    for o in meshes:
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            if wc.z < min_z:
                min_z = wc.z
    if math.isfinite(min_z) and abs(min_z) > 1e-5:
        top_level = [o for o in bpy.context.scene.objects if o.parent is None]
        for o in top_level:
            o.location.z -= min_z
        bpy.context.view_layer.update()

    filepath = os.path.join(OUT_DIR, filename)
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


def create_empty(name, loc=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    if parent:
        obj.parent = parent
    return obj


def create_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.02, mat=None, parent=None):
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
    add_uv_and_ao(obj)
    if parent:
        obj.parent = parent
    return obj


def create_cylinder(name, r1, r2, depth, segs=14, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r1,
        radius2=r2,
        depth=depth,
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
    add_uv_and_ao(obj)
    if parent:
        obj.parent = parent
    return obj


def create_ellipsoid(name, radii, segs=16, rings=12, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    bmesh.ops.scale(bm, vec=Vector(radii), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    add_uv_and_ao(obj)
    if parent:
        obj.parent = parent
    return obj


def create_torus_arc(name, major_r, minor_r, start_ang, end_ang, major_segs=20, minor_segs=12, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None):
    bm = bmesh.new()
    rings = []
    for i in range(major_segs + 1):
        u = start_ang + (end_ang - start_ang) * (i / major_segs)
        cx = math.cos(u) * major_r
        cy = math.sin(u) * major_r
        ring = []
        for j in range(minor_segs):
            v = (j / minor_segs) * math.tau
            r_off = minor_r * math.cos(v)
            z_off = minor_r * math.sin(v)
            vx = (major_r + r_off) * math.cos(u)
            vy = (major_r + r_off) * math.sin(u)
            ring.append(bm.verts.new((vx, vy, z_off)))
        rings.append(ring)

    for i in range(major_segs):
        r0 = rings[i]
        r1 = rings[i + 1]
        for j in range(minor_segs):
            jn = (j + 1) % minor_segs
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))

    # Cap ends if not full circle
    if abs((end_ang - start_ang) - math.tau) > 0.05:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    add_uv_and_ao(obj)
    if parent:
        obj.parent = parent
    return obj


# ---------------------------------------------------------------------------
# 1. ALPINE DEER (Facing +X in Blender -> +X in Three.js)
# ---------------------------------------------------------------------------
def build_alpine_deer():
    clear_scene()
    coat = make_mat("DeerCoat", (0.54, 0.31, 0.16), roughness=0.72)
    belly = make_mat("DeerBelly", (0.94, 0.90, 0.84), roughness=0.78)
    hoof = make_mat("DeerHoof", (0.14, 0.12, 0.11), roughness=0.52)
    antler = make_mat("DeerAntler", (0.86, 0.78, 0.62), roughness=0.58)
    nose = make_mat("DeerNose", (0.10, 0.09, 0.10), roughness=0.25, coat_weight=0.5)

    root = create_empty("DeerRoot", (0, 0, 0))
    # Torso centered at z=0.95, oriented along +X
    create_ellipsoid("Torso", (0.64, 0.28, 0.31), loc=(0.0, 0.0, 0.96), mat=coat, parent=root)
    create_ellipsoid("Chest", (0.34, 0.25, 0.30), loc=(0.36, 0.0, 0.99), mat=coat, parent=root)
    create_ellipsoid("Belly", (0.50, 0.21, 0.18), loc=(0.0, 0.0, 0.80), mat=belly, parent=root)

    # White winter tail
    create_ellipsoid("Tail", (0.16, 0.09, 0.11), loc=(-0.64, 0.0, 1.08), rot=(0, -0.45, 0), mat=belly, parent=root)

    # Neck & Head
    create_cylinder("Neck", 0.17, 0.12, 0.56, loc=(0.56, 0.0, 1.32), rot=(0, 0.38, 0), mat=coat, parent=root)
    head_pivot = create_empty("HeadPivot", (0.72, 0.0, 1.56), parent=root)
    create_ellipsoid("Head", (0.23, 0.14, 0.15), loc=(0.06, 0.0, 0.03), mat=coat, parent=head_pivot)
    create_ellipsoid("Snout", (0.15, 0.09, 0.09), loc=(0.24, 0.0, -0.01), mat=coat, parent=head_pivot)
    create_ellipsoid("Nose", (0.045, 0.045, 0.04), loc=(0.37, 0.0, 0.01), mat=nose, parent=head_pivot)

    for side in (-1, 1):
        create_ellipsoid(
            f"Eye_{side}", (0.032, 0.025, 0.032),
            loc=(0.15, side * 0.125, 0.07), mat=nose, parent=head_pivot
        )
        create_ellipsoid(
            f"Ear_{side}", (0.06, 0.04, 0.13),
            loc=(-0.03, side * 0.13, 0.16), rot=(side * 0.55, -0.35, 0), mat=coat, parent=head_pivot
        )
        # Sculpted alpine antlers
        create_cylinder(
            f"AntlerMain_{side}", 0.026, 0.018, 0.42,
            loc=(0.02, side * 0.11, 0.32), rot=(side * -0.42, -0.25, 0), mat=antler, parent=head_pivot
        )
        create_cylinder(
            f"AntlerTineA_{side}", 0.018, 0.010, 0.24,
            loc=(0.08, side * 0.21, 0.48), rot=(side * -0.18, 0.42, 0), mat=antler, parent=head_pivot
        )
        create_cylinder(
            f"AntlerTineB_{side}", 0.016, 0.009, 0.22,
            loc=(-0.03, side * 0.24, 0.44), rot=(side * -0.58, -0.38, 0), mat=antler, parent=head_pivot
        )

    # Articulated front & back leg pivots for bounding leap animation
    front_pivot = create_empty("FrontLegsPivot", (0.38, 0.0, 0.84), parent=root)
    back_pivot = create_empty("BackLegsPivot", (-0.42, 0.0, 0.86), parent=root)

    for side in (-1, 1):
        # Front leg
        create_cylinder(f"FrontUpper_{side}", 0.075, 0.055, 0.44, loc=(0.0, side * 0.15, -0.20), mat=coat, parent=front_pivot)
        create_cylinder(f"FrontLower_{side}", 0.048, 0.036, 0.44, loc=(0.02, side * 0.15, -0.58), mat=coat, parent=front_pivot)
        create_cylinder(f"FrontHoof_{side}", 0.042, 0.048, 0.09, loc=(0.03, side * 0.15, -0.80), mat=hoof, parent=front_pivot)
        # Back leg
        create_cylinder(f"BackUpper_{side}", 0.095, 0.062, 0.46, loc=(0.0, side * 0.16, -0.20), rot=(0, 0.18, 0), mat=coat, parent=back_pivot)
        create_cylinder(f"BackLower_{side}", 0.050, 0.038, 0.46, loc=(-0.05, side * 0.16, -0.58), rot=(0, -0.12, 0), mat=coat, parent=back_pivot)
        create_cylinder(f"BackHoof_{side}", 0.044, 0.050, 0.09, loc=(-0.02, side * 0.16, -0.82), mat=hoof, parent=back_pivot)

    finalize_and_export("alpine_deer.glb")


# ---------------------------------------------------------------------------
# 2. MOUNTAIN SNOW FOX (Facing +X)
# ---------------------------------------------------------------------------
def build_snow_fox():
    clear_scene()
    fur = make_mat("FoxFur", (0.90, 0.36, 0.12), roughness=0.68)
    cream = make_mat("FoxCream", (0.96, 0.95, 0.92), roughness=0.75)
    dark = make_mat("FoxDark", (0.14, 0.12, 0.13), roughness=0.45)

    root = create_empty("FoxRoot", (0, 0, 0))
    create_ellipsoid("Torso", (0.46, 0.19, 0.20), loc=(0.0, 0.0, 0.56), mat=fur, parent=root)
    create_ellipsoid("Belly", (0.36, 0.15, 0.12), loc=(0.05, 0.0, 0.45), mat=cream, parent=root)

    # Head & pointed ears
    head_pivot = create_empty("HeadPivot", (0.48, 0.0, 0.68), parent=root)
    create_ellipsoid("Head", (0.19, 0.15, 0.14), loc=(0.05, 0.0, 0.02), mat=fur, parent=head_pivot)
    create_ellipsoid("Cheeks", (0.12, 0.155, 0.08), loc=(0.07, 0.0, -0.03), mat=cream, parent=head_pivot)
    create_cylinder("Snout", 0.085, 0.035, 0.22, loc=(0.24, 0.0, -0.01), rot=(0, math.pi / 2, 0), mat=fur, parent=head_pivot)
    create_ellipsoid("Nose", (0.036, 0.036, 0.032), loc=(0.35, 0.0, 0.0), mat=dark, parent=head_pivot)

    for side in (-1, 1):
        create_ellipsoid(f"Eye_{side}", (0.028, 0.022, 0.028), loc=(0.14, side * 0.115, 0.05), mat=dark, parent=head_pivot)
        create_cylinder(
            f"Ear_{side}", 0.065, 0.012, 0.19, segs=8,
            loc=(0.01, side * 0.10, 0.18), rot=(side * -0.22, -0.14, 0), mat=fur, parent=head_pivot
        )

    # Bushy white-tipped tail
    tail_pivot = create_empty("TailPivot", (-0.42, 0.0, 0.60), parent=root)
    create_ellipsoid("TailBase", (0.32, 0.13, 0.13), loc=(-0.22, 0.0, 0.04), rot=(0, -0.18, 0), mat=fur, parent=tail_pivot)
    create_ellipsoid("TailTip", (0.16, 0.10, 0.10), loc=(-0.48, 0.0, 0.09), rot=(0, -0.22, 0), mat=cream, parent=tail_pivot)

    # Articulated legs
    front_pivot = create_empty("FrontLegsPivot", (0.28, 0.0, 0.46), parent=root)
    back_pivot = create_empty("BackLegsPivot", (-0.28, 0.0, 0.48), parent=root)
    for side in (-1, 1):
        create_cylinder(f"FrontLeg_{side}", 0.052, 0.036, 0.42, loc=(0.0, side * 0.11, -0.20), mat=dark, parent=front_pivot)
        create_cylinder(f"BackLeg_{side}", 0.058, 0.038, 0.44, loc=(0.0, side * 0.11, -0.21), mat=dark, parent=back_pivot)

    finalize_and_export("snow_fox.glb")


# ---------------------------------------------------------------------------
# 3. MAGNETIC GIFT PULLER PICKUP
# ---------------------------------------------------------------------------
def build_magnet_pickup():
    clear_scene()
    mag_red = make_mat("MagnetRed", (0.92, 0.14, 0.28), roughness=0.22, metallic=0.32, emission_color=(0.85, 0.08, 0.22), emission_strength=0.45, coat_weight=0.8)
    mag_silver = make_mat("MagnetSilver", (0.90, 0.94, 0.99), roughness=0.14, metallic=0.88, emission_color=(0.45, 0.85, 1.0), emission_strength=0.35)
    mag_ring = make_mat("MagnetField", (0.88, 0.32, 1.0), roughness=0.18, metallic=0.15, emission_color=(0.85, 0.25, 1.0), emission_strength=1.55)

    root = create_empty("MagnetRoot", (0, 0, 0))
    # Horseshoe U-arch (standing upright in XZ plane, rotated so it reads cleanly from all angles)
    create_torus_arc(
        "HorseshoeArch", major_r=0.42, minor_r=0.135,
        start_ang=0.0, end_ang=math.pi,
        loc=(0.0, 0.0, 0.72), rot=(math.pi / 2, 0, 0), mat=mag_red, parent=root
    )
    for side in (-1, 1):
        create_cylinder(f"Arm_{side}", 0.135, 0.135, 0.34, loc=(side * 0.42, 0.0, 0.55), mat=mag_red, parent=root)
        create_cylinder(f"PoleTip_{side}", 0.142, 0.142, 0.22, loc=(side * 0.42, 0.0, 0.28), mat=mag_silver, parent=root)

    # Orbiting glowing magnetic energy halo rings
    create_torus_arc(
        "HaloRing1", major_r=0.76, minor_r=0.036,
        start_ang=0.0, end_ang=math.tau,
        loc=(0.0, 0.0, 0.68), rot=(0.45, 0.35, 0), mat=mag_ring, parent=root
    )
    create_torus_arc(
        "HaloRing2", major_r=0.66, minor_r=0.028,
        start_ang=0.0, end_ang=math.tau,
        loc=(0.0, 0.0, 0.68), rot=(-0.55, -0.45, 0), mat=mag_ring, parent=root
    )

    finalize_and_export("magnet_pickup.glb")


# ---------------------------------------------------------------------------
# 4. SNOW PLOUGH SHIELD PICKUP
# ---------------------------------------------------------------------------
def build_plough_pickup():
    clear_scene()
    steel = make_mat("PloughSteel", (0.78, 0.85, 0.94), roughness=0.22, metallic=0.86, coat_weight=0.6)
    gold = make_mat("PloughGold", (0.98, 0.76, 0.14), roughness=0.20, metallic=0.82, emission_color=(0.95, 0.62, 0.05), emission_strength=0.55)
    glow = make_mat("PloughGlow", (0.18, 0.90, 1.0), roughness=0.14, metallic=0.2, emission_color=(0.14, 0.86, 1.0), emission_strength=1.55)

    root = create_empty("PloughPickupRoot", (0, 0, 0))
    # Armored chevron V-shield pickup
    for side in (-1, 1):
        create_box(
            f"BladeWing_{side}", (0.62, 0.14, 0.56),
            loc=(side * 0.26, 0.14, 0.64), rot=(0.18, 0, side * -0.52), bevel=0.03, mat=steel, parent=root
        )
        create_box(
            f"TrimBar_{side}", (0.64, 0.16, 0.09),
            loc=(side * 0.26, 0.17, 0.88), rot=(0.18, 0, side * -0.52), bevel=0.02, mat=gold, parent=root
        )
        create_box(
            f"GlowEdge_{side}", (0.64, 0.16, 0.08),
            loc=(side * 0.26, 0.12, 0.40), rot=(0.18, 0, side * -0.52), bevel=0.02, mat=glow, parent=root
        )

    # Central armored nose rib
    create_box("CenterSpine", (0.16, 0.26, 0.62), loc=(0.0, 0.28, 0.64), rot=(0.18, 0, 0), bevel=0.03, mat=gold, parent=root)
    # Protective energy ring around pickup
    create_torus_arc(
        "ShieldRing", major_r=0.80, minor_r=0.038,
        start_ang=0.0, end_ang=math.tau,
        loc=(0.0, 0.0, 0.64), rot=(math.pi / 2, 0, 0), mat=glow, parent=root
    )

    finalize_and_export("plough_pickup.glb")


# ---------------------------------------------------------------------------
# 5. SLED-MOUNTED 3D SNOW PLOUGH ATTACHMENT (Faces -Z downhill in Three.js)
# ---------------------------------------------------------------------------
def build_sled_plough():
    clear_scene()
    steel = make_mat("MountedPloughSteel", (0.76, 0.84, 0.94), roughness=0.22, metallic=0.88, coat_weight=0.65)
    gold = make_mat("MountedPloughGold", (0.98, 0.74, 0.12), roughness=0.20, metallic=0.85, emission_color=(0.95, 0.58, 0.06), emission_strength=0.45)
    glow = make_mat("MountedPloughGlow", (0.16, 0.92, 1.0), roughness=0.14, metallic=0.2, emission_color=(0.14, 0.88, 1.0), emission_strength=1.45)

    root = create_empty("SledPloughRoot", (0, 0, 0))
    # Wide sweeping V-blade mounted in front of the sled (-Y in Blender -> +Z in Three.js, we orient it in code)
    for side in (-1, 1):
        create_box(
            f"PlowWing_{side}", (0.92, 0.15, 0.68),
            loc=(side * 0.42, 0.16, 0.42), rot=(-0.22, 0, side * -0.48), bevel=0.035, mat=steel, parent=root
        )
        create_box(
            f"PlowLipTop_{side}", (0.94, 0.18, 0.10),
            loc=(side * 0.42, 0.10, 0.72), rot=(-0.22, 0, side * -0.48), bevel=0.02, mat=gold, parent=root
        )
        create_box(
            f"PlowEdgeGlow_{side}", (0.95, 0.17, 0.09),
            loc=(side * 0.42, 0.22, 0.12), rot=(-0.22, 0, side * -0.48), bevel=0.02, mat=glow, parent=root
        )
        # Mounting struts attaching back to sled bumper
        create_box(
            f"MountStrut_{side}", (0.10, 0.58, 0.10),
            loc=(side * 0.32, -0.22, 0.34), bevel=0.015, mat=gold, parent=root
        )

    create_box("PlowNoseRib", (0.18, 0.28, 0.74), loc=(0.0, 0.38, 0.42), rot=(-0.22, 0, 0), bevel=0.035, mat=gold, parent=root)

    finalize_and_export("sled_plough.glb")


if __name__ == "__main__":
    build_alpine_deer()
    build_snow_fox()
    build_magnet_pickup()
    build_plough_pickup()
    build_sled_plough()
