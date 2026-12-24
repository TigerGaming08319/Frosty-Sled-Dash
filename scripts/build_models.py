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

    # Store desired linear base color on material custom prop so add_uv_and_ao bakes rich RGB * AO into COLOR_0
    mat["rgb"] = list(base_color)

    # Connect VertexColor directly to Base Color so glTF 2.0 exports vibrant AO-shaded COLOR_0
    vcol = nodes.new(type="ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def add_uv_and_ao(obj, top_bright=1.08, bottom_dark=0.62):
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


def create_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.02, mat=None):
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
    return obj


def create_cylinder(name, radius_bottom, radius_top, depth, segs=16, loc=(0, 0, 0), rot=(0, 0, 0), mat=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=radius_bottom,
        radius2=radius_top,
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
    return obj


def create_sphere(name, radius, segs=18, rings=12, scale=(1, 1, 1), loc=(0, 0, 0), mat=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    if mat:
        obj.data.materials.append(mat)
    add_uv_and_ao(obj)
    return obj


def build_sled_rider():
    clear_scene()
    # Rich PBR materials for sled & realistic winter athlete
    mat_wood = make_mat("SledWood", (0.48, 0.22, 0.09), roughness=0.38, coat_weight=0.35)
    mat_wood_dark = make_mat("SledWoodDark", (0.24, 0.10, 0.04), roughness=0.48, coat_weight=0.2)
    mat_metal = make_mat("SteelRunner", (0.76, 0.82, 0.90), roughness=0.16, metallic=0.92, coat_weight=0.3)
    mat_grip = make_mat("HandleGrip", (0.10, 0.12, 0.15), roughness=0.68, metallic=0.05)

    # Realistic winter expedition gear palette
    mat_parka = make_mat("WinterCoat", (0.82, 0.10, 0.14), roughness=0.52, coat_weight=0.12)
    mat_parka_accent = make_mat("ParkaAccent", (0.12, 0.16, 0.24), roughness=0.58)
    mat_parka_trim = make_mat("CoatTrim", (0.93, 0.95, 0.98), roughness=0.84)
    mat_zipper = make_mat("ZipperMetal", (0.82, 0.85, 0.90), roughness=0.22, metallic=0.88)
    mat_pants = make_mat("SnowPants", (0.11, 0.18, 0.30), roughness=0.62)
    mat_knee_pad = make_mat("KneePad", (0.07, 0.10, 0.16), roughness=0.48, coat_weight=0.15)
    mat_boot_leather = make_mat("Boots", (0.15, 0.10, 0.07), roughness=0.46, coat_weight=0.18)
    mat_boot_sole = make_mat("BootSole", (0.06, 0.07, 0.09), roughness=0.78)
    mat_glove = make_mat("Glove", (0.09, 0.11, 0.15), roughness=0.54, coat_weight=0.1)
    mat_skin = make_mat("Skin", (0.92, 0.72, 0.58), roughness=0.52)
    mat_helmet = make_mat("Beanie", (0.06, 0.48, 0.62), roughness=0.22, metallic=0.18, coat_weight=0.85)
    mat_helmet_pad = make_mat("HelmetPad", (0.12, 0.15, 0.20), roughness=0.72)
    mat_scarf = make_mat("ScarfGold", (0.96, 0.70, 0.12), roughness=0.72)
    mat_goggle_frame = make_mat("GoggleFrame", (0.09, 0.12, 0.18), roughness=0.32, metallic=0.2)
    mat_goggle_lens = make_mat("Goggles", (0.08, 0.42, 0.68), roughness=0.06, metallic=0.88, coat_weight=1.0)

    root = bpy.data.objects.new("SledRoot", None)
    bpy.context.scene.collection.objects.link(root)

    # --- 1. PRECISION ALPINE SLED ---
    for side in (-1, 1):
        x = side * 0.44
        r_main = create_box(f"RunnerMain_{side}", (0.065, 1.98, 0.085), loc=(x, 0.05, 0.042), bevel=0.016, mat=mat_metal)
        r_main.parent = root
        r_tip1 = create_box(f"RunnerTip1_{side}", (0.062, 0.36, 0.072), loc=(x, -1.04, 0.135), rot=(0.56, 0, 0), bevel=0.014, mat=mat_metal)
        r_tip1.parent = root
        r_tip2 = create_box(f"RunnerTip2_{side}", (0.060, 0.32, 0.070), loc=(x, -1.21, 0.33), rot=(1.16, 0, 0), bevel=0.014, mat=mat_metal)
        r_tip2.parent = root
        for sy in (-0.65, 0.0, 0.65):
            st = create_cylinder(f"Strut_{side}_{sy}", 0.032, 0.028, 0.23, segs=12, loc=(x, sy, 0.175), mat=mat_metal)
            st.parent = root
        # Side grab rail / steering handle mounts positioned right at the rider's gloved hands
        handle_post = create_cylinder(f"HandlePost_{side}", 0.024, 0.024, 0.44, segs=12, loc=(side * 0.39, -0.44, 0.55), rot=(0.12, 0, side * -0.06), mat=mat_metal)
        handle_post.parent = root
        handle_grip = create_cylinder(f"HandleGrip_{side}", 0.032, 0.032, 0.18, segs=14, loc=(side * 0.36, -0.46, 0.76), rot=(0, math.pi / 2, side * 0.12), mat=mat_grip)
        handle_grip.parent = root

    bumper = create_cylinder("FrontBumper", 0.038, 0.038, 0.98, segs=16, loc=(0, -1.25, 0.43), rot=(0, math.pi / 2, 0), mat=mat_wood_dark)
    bumper.parent = root

    for sy in (-0.65, 0.0, 0.65):
        cb = create_box(f"Crossbar_{sy}", (0.98, 0.11, 0.06), loc=(0, sy, 0.285), bevel=0.012, mat=mat_wood_dark)
        cb.parent = root

    for i in range(5):
        sx = -0.40 + i * 0.20
        slat = create_box(f"DeckSlat_{i}", (0.165, 2.04, 0.052), loc=(sx, 0.02, 0.335), bevel=0.012, mat=mat_wood)
        slat.parent = root

    back = create_box("SledBackrest", (0.86, 0.10, 0.26), loc=(0, 0.96, 0.46), rot=(0.24, 0, 0), bevel=0.022, mat=mat_wood_dark)
    back.parent = root

    # --- 2. REALISTIC HUMAN-PROPORTIONED ARTICULATED SLED RIDER ---
    # RiderBody sits on the sled deck (pelvis/hips pivot)
    rider_pivot = bpy.data.objects.new("RiderBody", None)
    bpy.context.scene.collection.objects.link(rider_pivot)
    rider_pivot.location = (0, 0.24, 0.36)
    rider_pivot.parent = root

    # Pelvis / seated hips
    pelvis = create_sphere("Pelvis", 0.24, segs=20, rings=14, scale=(1.12, 0.92, 0.68), loc=(0, 0.02, 0.14), mat=mat_pants)
    pelvis.parent = rider_pivot

    # Legs (anatomical thighs, knee pads, tapered shins, multi-part winter snow boots)
    for side in (-1, 1):
        lx = side * 0.165
        # Upper thigh angled forward & slightly outward
        thigh = create_cylinder(
            f"Thigh_{side}", 0.115, 0.092, 0.50, segs=16,
            loc=(lx, -0.24, 0.14), rot=(math.pi / 2 - 0.16, 0, side * 0.10), mat=mat_pants,
        )
        thigh.parent = rider_pivot
        # Knee joint + reinforced snow-pant knee pad
        knee = create_sphere(
            f"Knee_{side}", 0.098, segs=14, rings=10, scale=(0.95, 1.05, 0.95),
            loc=(lx * 1.16, -0.49, 0.18), mat=mat_knee_pad,
        )
        knee.parent = rider_pivot
        # Lower leg / shin angled down toward front footrest
        shin = create_cylinder(
            f"Shin_{side}", 0.088, 0.072, 0.44, segs=16,
            loc=(lx * 1.24, -0.70, 0.12), rot=(math.pi / 2 + 0.24, 0, side * 0.04), mat=mat_pants,
        )
        shin.parent = rider_pivot
        # Winter boot cuff
        boot_cuff = create_cylinder(
            f"BootCuff_{side}", 0.086, 0.082, 0.14, segs=14,
            loc=(lx * 1.26, -0.89, 0.10), rot=(math.pi / 2 + 0.20, 0, 0), mat=mat_parka_trim,
        )
        boot_cuff.parent = rider_pivot
        # Sculpted winter boot upper & toe box
        boot_upper = create_box(
            f"Boot_{side}", (0.145, 0.26, 0.155),
            loc=(lx * 1.26, -0.98, 0.11), rot=(0.14, 0, side * 0.06), bevel=0.036, mat=mat_boot_leather,
        )
        boot_upper.parent = rider_pivot
        # Lugged rubber sole
        boot_sole = create_box(
            f"BootSole_{side}", (0.155, 0.28, 0.042),
            loc=(lx * 1.26, -0.99, 0.03), rot=(0.14, 0, side * 0.06), bevel=0.012, mat=mat_boot_sole,
        )
        boot_sole.parent = rider_pivot

    # Articulated TorsoPivot at waist (allows natural carve lean + high-speed tuck!)
    torso_pivot = bpy.data.objects.new("TorsoPivot", None)
    bpy.context.scene.collection.objects.link(torso_pivot)
    torso_pivot.location = (0, 0.02, 0.22)
    torso_pivot.parent = rider_pivot

    # Snow-skirt waist hem & belt trim
    waist_hem = create_cylinder("ParkaHem", 0.255, 0.240, 0.12, segs=20, loc=(0, 0.0, 0.06), mat=mat_parka_accent)
    waist_hem.parent = torso_pivot

    # Sculpted human-proportioned parka torso (lower waist -> athletic chest)
    torso_lower = create_cylinder(
        "TorsoLower", 0.235, 0.255, 0.28, segs=20,
        loc=(0, -0.02, 0.21), rot=(-0.18, 0, 0), mat=mat_parka,
    )
    torso_lower.scale = (1.12, 0.86, 1.0)
    torso_lower.parent = torso_pivot

    torso_chest = create_sphere(
        "Torso", 0.275, segs=22, rings=16, scale=(1.16, 0.86, 1.08),
        loc=(0, -0.06, 0.44), mat=mat_parka,
    )
    torso_chest.rotation_euler = (-0.20, 0, 0)
    torso_chest.parent = torso_pivot

    # Quilted parka baffle rings across chest for realistic puffy winter jacket silhouette
    for idx, (bz, bw, by) in enumerate([(0.24, 0.255, -0.02), (0.36, 0.275, -0.05), (0.48, 0.270, -0.07)]):
        baffle = create_cylinder(
            f"ParkaBaffle_{idx}", bw, bw * 0.99, 0.042, segs=20,
            loc=(0, by, bz), rot=(-0.18, 0, 0), mat=mat_parka,
        )
        baffle.scale = (1.14, 0.86, 1.0)
        baffle.parent = torso_pivot

    # Dark shoulder yoke panels & metallic front zipper placket
    yoke = create_sphere(
        "ShoulderYoke", 0.27, segs=20, rings=12, scale=(1.22, 0.84, 0.52),
        loc=(0, -0.07, 0.56), mat=mat_parka_accent,
    )
    yoke.rotation_euler = (-0.18, 0, 0)
    yoke.parent = torso_pivot

    zipper_flap = create_box(
        "ParkaZipper", (0.042, 0.032, 0.50),
        loc=(0, -0.27, 0.34), rot=(-0.20, 0, 0), bevel=0.008, mat=mat_zipper,
    )
    zipper_flap.parent = torso_pivot

    # Plush fur-lined high winter parka collar
    collar = create_cylinder(
        "CollarTrim", 0.205, 0.195, 0.11, segs=20,
        loc=(0, -0.09, 0.65), rot=(-0.12, 0, 0), mat=mat_parka_trim,
    )
    collar.parent = torso_pivot

    # Continuous articulated parka sleeves: shoulders -> upper arms -> elbows -> forearms -> gloves gripping sled handles!
    for side in (-1, 1):
        sh_x = side * 0.285
        # Seamless deltoid shoulder cap tucked into parka yoke
        shoulder = create_sphere(
            f"Shoulder_{side}", 0.108, segs=16, rings=12, scale=(1.04, 1.02, 1.04),
            loc=(sh_x, -0.08, 0.52), mat=mat_parka_accent,
        )
        shoulder.parent = torso_pivot

        # Upper arm flowing smoothly down & forward to elbow
        upper_arm = create_cylinder(
            f"UpperArm_{side}", 0.090, 0.078, 0.36, segs=16,
            loc=(side * 0.325, -0.22, 0.37), rot=(0.66, 0, side * -0.14), mat=mat_parka,
        )
        upper_arm.parent = torso_pivot

        # Elbow sleeve bend (matching parka red so arm reads as continuous winter sleeve)
        elbow = create_sphere(
            f"Elbow_{side}", 0.082, segs=14, rings=10,
            loc=(side * 0.36, -0.35, 0.24), mat=mat_parka,
        )
        elbow.parent = torso_pivot

        # Forearm reaching forward into the handlebar grip
        forearm = create_cylinder(
            f"Forearm_{side}", 0.076, 0.064, 0.34, segs=16,
            loc=(side * 0.36, -0.51, 0.21), rot=(1.42, 0, side * 0.04), mat=mat_parka,
        )
        forearm.parent = torso_pivot

        # Wrist cuff right at the glove
        cuff = create_cylinder(
            f"WristCuff_{side}", 0.068, 0.064, 0.065, segs=14,
            loc=(side * 0.36, -0.66, 0.19), rot=(1.44, 0, 0), mat=mat_parka_trim,
        )
        cuff.parent = torso_pivot

        # Gloved hand wrapped directly around HandleGrip (world y=-0.46, z=0.76 -> torso local y=-0.72, z=0.18)
        glove_palm = create_box(
            f"GlovePalm_{side}", (0.098, 0.125, 0.082),
            loc=(side * 0.36, -0.72, 0.18), rot=(0.15, 0, side * 0.10), bevel=0.026, mat=mat_glove,
        )
        glove_palm.parent = torso_pivot
        glove_thumb = create_cylinder(
            f"GloveThumb_{side}", 0.024, 0.020, 0.085, segs=10,
            loc=(side * 0.31, -0.72, 0.21), rot=(0.6, side * 0.5, 0), mat=mat_glove,
        )
        glove_thumb.parent = torso_pivot

    # Flowing knit scarf wrapped around neck + 2 articulated trailing segments
    scarf_neck = create_cylinder(
        "ScarfNeck", 0.195, 0.195, 0.12, segs=20,
        loc=(0, -0.09, 0.69), rot=(-0.10, 0, 0), mat=mat_scarf,
    )
    scarf_neck.parent = torso_pivot

    scarf1 = bpy.data.objects.new("ScarfTail1", None)
    bpy.context.scene.collection.objects.link(scarf1)
    scarf1.location = (0.12, 0.08, 0.68)
    scarf1.parent = torso_pivot
    s1_mesh = create_box("ScarfSeg1", (0.135, 0.44, 0.044), loc=(0, 0.21, -0.02), bevel=0.014, mat=mat_scarf)
    s1_mesh.parent = scarf1

    scarf2 = bpy.data.objects.new("ScarfTail2", None)
    bpy.context.scene.collection.objects.link(scarf2)
    scarf2.location = (0, 0.41, -0.02)
    scarf2.parent = scarf1
    s2_mesh = create_box("ScarfSeg2", (0.125, 0.42, 0.040), loc=(0, 0.20, 0.01), bevel=0.012, mat=mat_scarf)
    s2_mesh.parent = scarf2

    # --- 3. ARTICULATED HEAD PIVOT (realistic proportions + alpine helmet + reflective ski goggles) ---
    head_pivot = bpy.data.objects.new("HeadPivot", None)
    bpy.context.scene.collection.objects.link(head_pivot)
    head_pivot.location = (0, -0.10, 0.76)
    head_pivot.parent = torso_pivot

    # Neck
    neck = create_cylinder("Neck", 0.088, 0.082, 0.14, segs=14, loc=(0, 0.0, 0.02), mat=mat_skin)
    neck.parent = head_pivot

    # Human-proportioned sculpted head (cranium + tapered jaw/chin + nose bridge)
    head = create_sphere("Head", 0.185, segs=22, rings=16, scale=(0.90, 0.98, 1.08), loc=(0, -0.01, 0.16), mat=mat_skin)
    head.parent = head_pivot

    jaw = create_sphere("Jaw", 0.135, segs=16, rings=12, scale=(0.82, 0.92, 0.85), loc=(0, -0.055, 0.075), mat=mat_skin)
    jaw.parent = head_pivot

    nose = create_sphere("Nose", 0.036, segs=10, rings=8, scale=(0.85, 1.35, 1.0), loc=(0, -0.185, 0.135), mat=mat_skin)
    nose.parent = head_pivot

    # Reflective curved ski goggles (stays visible across helmets)
    goggle_frame = create_box(
        "GogglesFrame", (0.28, 0.11, 0.115),
        loc=(0, -0.155, 0.175), bevel=0.032, mat=mat_goggle_frame,
    )
    goggle_frame.parent = head_pivot

    goggle_lens = create_sphere(
        "Goggles", 0.145, segs=20, rings=12, scale=(0.94, 0.42, 0.36),
        loc=(0, -0.195, 0.175), mat=mat_goggle_lens,
    )
    goggle_lens.parent = head_pivot

    goggle_strap = create_cylinder(
        "GogglesStrap", 0.198, 0.198, 0.055, segs=20,
        loc=(0, 0.0, 0.175), mat=mat_goggle_frame,
    )
    goggle_strap.parent = head_pivot

    # Default Alpine Ski Helmet (uses Beanie/BeanieCuff/PomPom names so unlockable helmets swap cleanly!)
    helmet_shell = create_sphere(
        "Beanie", 0.215, segs=24, rings=16, scale=(0.98, 1.08, 0.94),
        loc=(0, 0.01, 0.23), mat=mat_helmet,
    )
    helmet_shell.parent = head_pivot

    helmet_rim = create_cylinder(
        "BeanieCuff", 0.214, 0.208, 0.055, segs=22,
        loc=(0, 0.0, 0.195), rot=(-0.10, 0, 0), mat=mat_helmet_pad,
    )
    helmet_rim.parent = head_pivot

    helmet_vent = create_box(
        "PomPom", (0.068, 0.26, 0.042),
        loc=(0, 0.02, 0.415), rot=(-0.08, 0, 0), bevel=0.012, mat=mat_parka_trim,
    )
    helmet_vent.parent = head_pivot

    for side in (-1, 1):
        ear_pad = create_box(
            f"HelmetEarPad_{side}", (0.048, 0.115, 0.135),
            loc=(side * 0.195, 0.02, 0.135), bevel=0.018, mat=mat_helmet_pad,
        )
        ear_pad.parent = head_pivot

    finalize_and_export("sled_rider.glb")


def build_pine_tree():
    clear_scene()
    mat_bark = make_mat("PineBark", (0.24, 0.14, 0.08), roughness=0.90)
    mat_foliage_dark = make_mat("PineNeedlesDeep", (0.04, 0.19, 0.10), roughness=0.82)
    mat_foliage_mid = make_mat("PineNeedles", (0.07, 0.28, 0.15), roughness=0.76)
    mat_foliage_tip = make_mat("PineNeedlesHi", (0.11, 0.36, 0.19), roughness=0.72)
    mat_snow = make_mat("TreeSnow", (0.94, 0.97, 1.0), roughness=0.52, coat_weight=0.22)

    # Fluted gnarled alpine spruce trunk with subtle root flare at base
    bm_t = bmesh.new()
    trunk_segs = 14
    trunk_rings = 7
    trunk_h = 4.55
    ring_verts = []
    for r_idx in range(trunk_rings + 1):
        t = r_idx / trunk_rings
        z = t * trunk_h
        # Root flare at base, natural taper to tip
        flare = 0.14 * ((1.0 - min(1.0, t * 4.5)) ** 2)
        base_r = (0.27 * (1.0 - t * 0.84)) + flare
        row = []
        for s in range(trunk_segs):
            ang = (s / trunk_segs) * math.pi * 2.0
            bark_ridge = 1.0 + 0.08 * math.sin(ang * 5.0 + t * 4.0) + 0.05 * math.cos(ang * 7.0 - t * 6.0)
            rr = base_r * bark_ridge
            row.append(bm_t.verts.new((math.cos(ang) * rr, math.sin(ang) * rr, z)))
        ring_verts.append(row)
    for r_idx in range(trunk_rings):
        for s in range(trunk_segs):
            sn = (s + 1) % trunk_segs
            bm_t.faces.new((
                ring_verts[r_idx][s],
                ring_verts[r_idx][sn],
                ring_verts[r_idx + 1][sn],
                ring_verts[r_idx + 1][s],
            ))
    bm_t.faces.new(list(reversed(ring_verts[0])))
    bm_t.faces.new(ring_verts[-1])
    t_mesh = bpy.data.meshes.new("Trunk")
    bm_t.to_mesh(t_mesh)
    bm_t.free()
    t_obj = bpy.data.objects.new("Trunk", t_mesh)
    bpy.context.scene.collection.objects.link(t_obj)
    t_obj.data.materials.append(mat_bark)
    add_uv_and_ao(t_obj, top_bright=0.92, bottom_dark=0.48)

    # Helper to build a single drooping pine bough frond + optional sculpted snow pillow on top
    def add_bough(b_name, origin_z, azimuth, length, width, thickness, droop, fmat, add_snow_pillow=True):
        # Tapered arched bough mesh along +X in local space, then rotated to azimuth
        bm = bmesh.new()
        steps = 4
        # Cross-section diamond/leaf profile at each step along branch length
        rings = []
        for i in range(steps + 1):
            u = i / steps
            x = u * length
            # Arch slightly up then droop gracefully toward tip
            z = math.sin(u * math.pi * 0.7) * 0.10 - (u ** 1.65) * droop
            w = width * math.sin(min(1.0, u * 0.85 + 0.15) * math.pi) * (1.0 - u * 0.35)
            h_top = thickness * (1.0 - u * 0.55)
            h_bot = thickness * 0.55 * (1.0 - u * 0.65)
            if i == steps:
                tip = bm.verts.new((x + 0.08, 0.0, z - 0.03))
                rings.append([tip])
            else:
                v_l = bm.verts.new((x, -w, z - h_bot * 0.35))
                v_t = bm.verts.new((x, 0.0, z + h_top))
                v_r = bm.verts.new((x, w, z - h_bot * 0.35))
                v_b = bm.verts.new((x, 0.0, z - h_bot))
                rings.append([v_l, v_t, v_r, v_b])
        # Close root cap
        bm.faces.new(list(reversed(rings[0])))
        for i in range(steps - 1):
            r0, r1 = rings[i], rings[i + 1]
            for k in range(4):
                kn = (k + 1) % 4
                bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
        # Connect last ring to tip
        last_r = rings[steps - 1]
        tip_v = rings[steps][0]
        for k in range(4):
            kn = (k + 1) % 4
            bm.faces.new((last_r[k], last_r[kn], tip_v))

        b_mesh = bpy.data.meshes.new(b_name)
        bm.to_mesh(b_mesh)
        bm.free()
        b_obj = bpy.data.objects.new(b_name, b_mesh)
        bpy.context.scene.collection.objects.link(b_obj)
        b_obj.location = (0, 0, origin_z)
        b_obj.rotation_euler = (0, 0, azimuth)
        b_obj.data.materials.append(fmat)
        add_uv_and_ao(b_obj, top_bright=1.12, bottom_dark=0.52)

        if add_snow_pillow:
            # Organic snow cushion resting on the upper surface of the drooping bough
            bm_s = bmesh.new()
            s_steps = 3
            s_rings = []
            for i in range(s_steps + 1):
                u = 0.14 + (i / s_steps) * 0.72
                x = u * length
                z = math.sin(u * math.pi * 0.7) * 0.10 - (u ** 1.65) * droop + thickness * (1.0 - u * 0.55) * 0.72
                w = width * 0.74 * math.sin(min(1.0, u * 0.85 + 0.15) * math.pi) * (1.0 - u * 0.32)
                st = thickness * 0.58 * (1.0 - abs(u - 0.5) * 0.8)
                if i == 0 or i == s_steps:
                    s_rings.append([bm_s.verts.new((x, 0.0, z + 0.01))])
                else:
                    s_rings.append([
                        bm_s.verts.new((x, -w, z - 0.02)),
                        bm_s.verts.new((x, 0.0, z + st)),
                        bm_s.verts.new((x, w, z - 0.02)),
                        bm_s.verts.new((x, 0.0, z - 0.03)),
                    ])
            # Start cap to ring 1
            for k in range(4):
                kn = (k + 1) % 4
                bm_s.faces.new((s_rings[0][0], s_rings[1][kn], s_rings[1][k]))
            # Middle quad strip
            for k in range(4):
                kn = (k + 1) % 4
                bm_s.faces.new((s_rings[1][k], s_rings[1][kn], s_rings[2][kn], s_rings[2][k]))
            # Ring 2 to end cap
            for k in range(4):
                kn = (k + 1) % 4
                bm_s.faces.new((s_rings[2][k], s_rings[2][kn], s_rings[3][0]))

            s_mesh = bpy.data.meshes.new(f"{b_name}_Snow")
            bm_s.to_mesh(s_mesh)
            bm_s.free()
            s_obj = bpy.data.objects.new(f"{b_name}_Snow", s_mesh)
            bpy.context.scene.collection.objects.link(s_obj)
            s_obj.location = (0, 0, origin_z)
            s_obj.rotation_euler = (0, 0, azimuth)
            s_obj.data.materials.append(mat_snow)
            add_uv_and_ao(s_obj, top_bright=1.05, bottom_dark=0.82)

    # 7 rich staggered radial whorls of drooping spruce boughs from lower skirt to alpine crown
    whorls = [
        # (z, count, base_len, width, thick, droop, mat, azimuth_offset)
        (1.18, 8, 1.62, 0.56, 0.24, 0.48, mat_foliage_dark, 0.0),
        (1.78, 8, 1.44, 0.52, 0.22, 0.42, mat_foliage_mid, 0.39),
        (2.34, 7, 1.24, 0.47, 0.20, 0.36, mat_foliage_dark, 0.18),
        (2.88, 7, 1.04, 0.42, 0.19, 0.30, mat_foliage_mid, 0.62),
        (3.38, 6, 0.84, 0.37, 0.17, 0.24, mat_foliage_tip, 0.28),
        (3.84, 6, 0.62, 0.31, 0.15, 0.18, mat_foliage_mid, 0.75),
        (4.26, 5, 0.42, 0.24, 0.13, 0.11, mat_foliage_tip, 0.40),
    ]
    for w_idx, (wz, b_count, blen, bw, bth, bdroop, bmat, az_off) in enumerate(whorls):
        # Inner dark foliage core disc per whorl so the tree interior has lush dense depth
        core_r = blen * 0.46
        create_cylinder(
            f"FoliageCore_{w_idx}",
            core_r,
            core_r * 0.32,
            0.48,
            segs=10,
            loc=(0, 0, wz + 0.06),
            mat=mat_foliage_dark,
        )
        for b_i in range(b_count):
            az = az_off + (b_i / b_count) * math.pi * 2.0 + math.sin(w_idx * 2.1 + b_i * 1.7) * 0.14
            len_var = blen * (0.90 + 0.18 * math.sin(b_i * 2.7 + w_idx * 1.3))
            droop_var = bdroop * (0.88 + 0.22 * math.cos(b_i * 1.9 + w_idx))
            add_bough(
                f"Bough_{w_idx}_{b_i}",
                wz,
                az,
                len_var,
                bw,
                bth,
                droop_var,
                bmat,
                add_snow_pillow=(w_idx >= 1 or b_i % 2 == 0),
            )

    # Sculpted snow-dusted alpine crown spire
    create_cylinder("CrownNeedle", 0.26, 0.02, 0.72, segs=10, loc=(0, 0, 4.72), mat=mat_foliage_tip)
    create_cylinder("CrownSnow", 0.19, 0.02, 0.46, segs=10, loc=(0, 0, 4.88), mat=mat_snow)

    finalize_and_export("pine_tree.glb")


def build_gift_box():
    clear_scene()
    # Keep neutral white vertex colors on GiftWrap/GiftRibbon so Three.js runtime material.color tints cleanly!
    mat_box = make_mat("GiftWrap", (1.0, 1.0, 1.0), roughness=0.28, coat_weight=0.45)
    mat_ribbon = make_mat("GiftRibbon", (1.0, 1.0, 1.0), roughness=0.16, metallic=0.62, coat_weight=0.65)

    create_box("GiftBase", (0.94, 0.94, 0.78), loc=(0, 0, 0.39), bevel=0.045, mat=mat_box)
    create_box("GiftLid", (1.02, 1.02, 0.22), loc=(0, 0, 0.84), bevel=0.04, mat=mat_box)
    create_box("RibbonX", (1.055, 0.18, 0.99), loc=(0, 0, 0.49), bevel=0.018, mat=mat_ribbon)
    create_box("RibbonY", (0.18, 1.055, 0.99), loc=(0, 0, 0.49), bevel=0.018, mat=mat_ribbon)

    create_sphere("BowKnot", 0.135, segs=16, rings=10, loc=(0, 0, 1.02), mat=mat_ribbon)
    for angle in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
        lx = math.cos(angle) * 0.21
        ly = math.sin(angle) * 0.21
        loop = create_sphere(
            f"BowLoop_{int(math.degrees(angle))}",
            0.165,
            segs=16,
            rings=10,
            scale=(1.38, 0.72, 0.88),
            loc=(lx, ly, 1.10),
            mat=mat_ribbon,
        )
        loop.rotation_euler = (0, 0, angle)

    finalize_and_export("gift_box.glb")


def build_turbo_pickup():
    clear_scene()
    mat_core = make_mat(
        "TurboCore",
        (0.14, 0.92, 1.0),
        roughness=0.12,
        metallic=0.25,
        emission_color=(0.12, 0.84, 1.0),
        emission_strength=1.65,
        coat_weight=0.8,
    )
    mat_ring = make_mat(
        "TurboRing",
        (1.0, 0.78, 0.14),
        roughness=0.16,
        metallic=0.92,
        emission_color=(1.0, 0.65, 0.08),
        emission_strength=0.55,
        coat_weight=0.6,
    )

    bpy.ops.mesh.primitive_torus_add(
        major_segments=32,
        minor_segments=14,
        major_radius=0.62,
        minor_radius=0.09,
        location=(0, 0, 0.72),
        rotation=(math.pi / 2, 0, 0),
    )
    ring = bpy.context.active_object
    ring.name = "TurboHalo"
    ring.data.materials.append(mat_ring)
    add_uv_and_ao(ring)

    create_cylinder("CrystalTop", 0.34, 0.0, 0.56, segs=8, loc=(0, 0, 1.00), mat=mat_core)
    create_cylinder("CrystalBot", 0.0, 0.34, 0.56, segs=8, loc=(0, 0, 0.44), mat=mat_core)
    create_box("BoltFin1", (0.76, 0.14, 0.14), loc=(0, 0, 0.72), rot=(0, 0.65, 0), bevel=0.02, mat=mat_ring)
    create_box("BoltFin2", (0.76, 0.14, 0.14), loc=(0, 0, 0.72), rot=(0, -0.65, 0), bevel=0.02, mat=mat_ring)

    finalize_and_export("turbo_pickup.glb")


def build_finish_arch():
    clear_scene()
    mat_timber = make_mat("ArchTimber", (0.38, 0.18, 0.07), roughness=0.58, coat_weight=0.18)
    mat_red = make_mat("BannerRed", (0.88, 0.10, 0.16), roughness=0.42)
    mat_white = make_mat("BannerWhite", (0.95, 0.97, 1.0), roughness=0.48)
    mat_gold = make_mat("ArchGold", (0.98, 0.76, 0.14), roughness=0.20, metallic=0.88, coat_weight=0.45)
    mat_lantern = make_mat(
        "LanternGlow",
        (1.0, 0.88, 0.52),
        roughness=0.18,
        emission_color=(1.0, 0.78, 0.32),
        emission_strength=2.4,
    )
    mat_snow = make_mat("RoofSnow", (0.94, 0.98, 1.0), roughness=0.52, coat_weight=0.2)

    span = 11.0
    post_x = span * 0.5

    for side in (-1, 1):
        px = side * post_x
        create_box(f"Plinth_{side}", (1.1, 1.1, 0.85), loc=(px, 0, 0.425), bevel=0.06, mat=mat_white)
        create_cylinder(f"Pillar_{side}", 0.34, 0.30, 5.4, segs=16, loc=(px, 0, 3.3), mat=mat_timber)
        create_box(f"Brace_{side}", (1.8, 0.26, 0.26), loc=(px - side * 0.7, 0, 5.15), rot=(0, side * 0.65, 0), bevel=0.03, mat=mat_timber)
        create_box(f"LanternFrame_{side}", (0.42, 0.42, 0.58), loc=(px - side * 0.85, 0, 4.35), bevel=0.04, mat=mat_gold)
        create_sphere(f"LanternBulb_{side}", 0.19, segs=14, rings=10, loc=(px - side * 0.85, 0, 4.35), mat=mat_lantern)

    create_box("TopBeam", (span + 2.2, 0.65, 0.62), loc=(0, 0, 5.95), bevel=0.05, mat=mat_timber)
    create_box("SnowRoof", (span + 2.5, 1.05, 0.36), loc=(0, 0, 6.40), bevel=0.08, mat=mat_snow)

    tiles = 12
    tile_w = (span - 0.8) / tiles
    for i in range(tiles):
        tx = -(span - 0.8) * 0.5 + (i + 0.5) * tile_w
        for row in range(2):
            m = mat_red if (i + row) % 2 == 0 else mat_white
            create_box(
                f"Checker_{i}_{row}",
                (tile_w * 0.96, 0.14, 0.42),
                loc=(tx, 0, 5.40 - row * 0.44),
                bevel=0.012,
                mat=m,
            )

    create_sphere("FinishCrest", 0.55, segs=18, rings=12, scale=(1.1, 0.45, 1.1), loc=(0, 0, 6.85), mat=mat_gold)

    finalize_and_export("finish_arch.glb")


def build_boulder():
    clear_scene()
    mat_rock = make_mat("AlpineRock", (0.26, 0.30, 0.38), roughness=0.86)
    mat_snow = make_mat("RockSnow", (0.94, 0.97, 1.0), roughness=0.52, coat_weight=0.18)

    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Multi-frequency stratified granite ridges & angular rock cleavage
        ridge1 = 1.0 - abs(math.sin(x * 2.8 + y * 2.1 + z * 1.4))
        ridge2 = 1.0 - abs(math.cos(z * 4.5 - x * 3.1 + y * 2.3))
        strata = math.sin(z * 9.5 + x * 2.2) * 0.045
        disp = (ridge1 - 0.5) * 0.24 + (ridge2 - 0.5) * 0.12 + strata
        v.co *= (1.0 + disp)
        v.co.z *= 0.74
        if v.co.z < -0.24:
            v.co.z = -0.24
    mesh = bpy.data.meshes.new("AlpineBoulder")
    bm.to_mesh(mesh)
    bm.free()
    rock = bpy.data.objects.new("AlpineBoulder", mesh)
    bpy.context.scene.collection.objects.link(rock)
    rock.data.materials.append(mat_rock)
    add_uv_and_ao(rock, top_bright=1.04, bottom_dark=0.45)

    # Organic wind-sculpted snow cap nestled across the boulder crown
    bm_s = bmesh.new()
    bmesh.ops.create_icosphere(bm_s, subdivisions=3, radius=0.90)
    for v in bm_s.verts:
        v.co.x *= 1.02
        v.co.y *= 0.94
        if v.co.z < 0:
            v.co.z *= 0.12
        else:
            v.co.z *= 0.38
        v.co.z += 0.05 * math.sin(v.co.x * 4.2 + v.co.y * 3.5)
    smesh = bpy.data.meshes.new("BoulderSnowCap")
    bm_s.to_mesh(smesh)
    bm_s.free()
    snow = bpy.data.objects.new("BoulderSnowCap", smesh)
    bpy.context.scene.collection.objects.link(snow)
    snow.location = (0, 0, 0.50)
    snow.rotation_euler = (0.06, -0.04, 0)
    snow.data.materials.append(mat_snow)
    add_uv_and_ao(snow, top_bright=1.04, bottom_dark=0.80)

    finalize_and_export("rock_boulder.glb")


def build_rescue_helicopter():
    clear_scene()
    mat_red = make_mat("HeliRed", (0.86, 0.09, 0.15), roughness=0.34, coat_weight=0.45)
    mat_white = make_mat("HeliWhite", (0.95, 0.97, 1.0), roughness=0.38, coat_weight=0.35)
    mat_yellow = make_mat("HeliYellow", (0.98, 0.78, 0.10), roughness=0.32, coat_weight=0.3)
    mat_dark = make_mat("HeliDark", (0.14, 0.18, 0.24), roughness=0.45, metallic=0.65)
    mat_steel = make_mat("HeliSteel", (0.64, 0.72, 0.80), roughness=0.25, metallic=0.88)
    mat_glass = make_mat("HeliGlass", (0.08, 0.22, 0.38), roughness=0.08, metallic=0.35, coat_weight=0.95)
    mat_blade = make_mat("HeliBlade", (0.12, 0.14, 0.18), roughness=0.40, metallic=0.25)
    mat_light = make_mat(
        "HeliSearchlight",
        (1.0, 0.96, 0.82),
        roughness=0.12,
        emission_color=(1.0, 0.94, 0.72),
        emission_strength=2.8,
    )
    mat_beacon = make_mat(
        "HeliBeacon",
        (1.0, 0.36, 0.08),
        roughness=0.18,
        emission_color=(1.0, 0.38, 0.06),
        emission_strength=2.4,
    )

    root = bpy.data.objects.new("HelicopterRoot", None)
    bpy.context.scene.collection.objects.link(root)

    # Landing skids (resting at z = 0)
    for side in (-1, 1):
        sx = side * 0.98
        skid = create_cylinder(
            f"SkidTube_{side}", 0.065, 0.065, 3.5, segs=12,
            loc=(sx, -0.05, 0.08), rot=(math.pi / 2, 0, 0), mat=mat_steel,
        )
        skid.parent = root
        # Curved upturned front ski tips
        tip = create_cylinder(
            f"SkidTip_{side}", 0.062, 0.052, 0.52, segs=10,
            loc=(sx, -1.96, 0.22), rot=(math.pi / 2 - 0.56, 0, 0), mat=mat_steel,
        )
        tip.parent = root
        # Angled struts connecting skid to cabin belly
        for sy in (-0.82, 0.78):
            strut = create_cylinder(
                f"SkidStrut_{side}_{sy}", 0.048, 0.048, 0.72, segs=10,
                loc=(side * 0.78, sy, 0.42), rot=(0, side * -0.45, 0), mat=mat_dark,
            )
            strut.parent = root

    # Main fuselage body (sculpted rounded rescue cabin)
    cabin_main = create_sphere(
        "CabinMain", 1.18, segs=22, rings=14,
        scale=(0.86, 1.72, 0.78), loc=(0, -0.05, 1.24), mat=mat_red,
    )
    cabin_main.parent = root

    # Crisp white upper fairing & stripe band
    cabin_top = create_sphere(
        "CabinTop", 1.05, segs=20, rings=12,
        scale=(0.76, 1.48, 0.52), loc=(0, 0.05, 1.68), mat=mat_white,
    )
    cabin_top.parent = root

    # High-vis yellow rescue stripe along both sides
    for side in (-1, 1):
        stripe = create_box(
            f"RescueStripe_{side}", (0.10, 2.35, 0.22),
            loc=(side * 0.95, -0.02, 1.22), bevel=0.025, mat=mat_yellow,
        )
        stripe.parent = root
        # Side cabin rescue door windows
        win = create_box(
            f"SideWindow_{side}", (0.12, 0.92, 0.48),
            loc=(side * 0.94, -0.18, 1.48), bevel=0.04, mat=mat_glass,
        )
        win.parent = root

    # Curved glossy cockpit windshield (nose faces -Y in Blender -> +Z in glTF)
    windshield = create_sphere(
        "CockpitCanopy", 0.96, segs=20, rings=12,
        scale=(0.82, 1.15, 0.62), loc=(0, -1.06, 1.38), mat=mat_glass,
    )
    windshield.parent = root

    # Nose radome & searchlight pod
    nose_pod = create_box(
        "SearchlightPod", (0.34, 0.38, 0.28),
        loc=(0, -1.86, 0.88), rot=(0.24, 0, 0), bevel=0.04, mat=mat_dark,
    )
    nose_pod.parent = root
    search_lens = create_sphere(
        "SearchlightLens", 0.14, segs=12, rings=8,
        scale=(1.0, 0.5, 1.0), loc=(0, -2.02, 0.84), mat=mat_light,
    )
    search_lens.parent = root

    # Twin turbine engine housing on roof
    engine_cowl = create_box(
        "EngineCowl", (0.94, 1.78, 0.56),
        loc=(0, 0.18, 2.02), bevel=0.14, mat=mat_white,
    )
    engine_cowl.parent = root
    for side in (-1, 1):
        exhaust = create_cylinder(
            f"Exhaust_{side}", 0.14, 0.12, 0.46, segs=12,
            loc=(side * 0.32, 1.14, 2.02), rot=(math.pi / 2, 0, side * 0.18), mat=mat_dark,
        )
        exhaust.parent = root

    # Belly rescue hoist winch housing
    winch_box = create_cylinder(
        "BellyWinch", 0.22, 0.18, 0.22, segs=12,
        loc=(0, -0.10, 0.54), mat=mat_yellow,
    )
    winch_box.parent = root

    # Tapered tail boom extending aft (+Y in Blender -> -Z in glTF)
    tail_boom = create_cylinder(
        "TailBoom", 0.44, 0.16, 3.65, segs=14,
        loc=(0, 2.72, 1.48), rot=(-math.pi / 2 + 0.05, 0, 0), mat=mat_red,
    )
    tail_boom.parent = root

    # Yellow high-vis band on tail boom
    tail_band = create_cylinder(
        "TailBand", 0.29, 0.24, 0.48, segs=14,
        loc=(0, 3.10, 1.52), rot=(-math.pi / 2 + 0.05, 0, 0), mat=mat_yellow,
    )
    tail_band.parent = root

    # Horizontal tail stabilizers
    for side in (-1, 1):
        h_stab = create_box(
            f"HorizStab_{side}", (0.86, 0.42, 0.07),
            loc=(side * 0.52, 3.72, 1.58), rot=(0, 0, side * -0.08), bevel=0.02, mat=mat_white,
        )
        h_stab.parent = root

    # Swept vertical tail fin
    v_fin = create_box(
        "VerticalFin", (0.14, 0.84, 1.38),
        loc=(0, 4.46, 2.02), rot=(0.28, 0, 0), bevel=0.04, mat=mat_red,
    )
    v_fin.parent = root
    v_fin_tip = create_box(
        "VerticalFinTip", (0.16, 0.72, 0.28),
        loc=(0, 4.62, 2.58), rot=(0.28, 0, 0), bevel=0.03, mat=mat_yellow,
    )
    v_fin_tip.parent = root

    # Flashing rescue strobe beacons (top of tail fin & belly)
    beacon_top = create_sphere(
        "BeaconTop", 0.11, segs=10, rings=8, loc=(0, 4.72, 2.78), mat=mat_beacon,
    )
    beacon_top.parent = root
    beacon_belly = create_sphere(
        "BeaconBelly", 0.10, segs=10, rings=8, loc=(0, 0.65, 0.56), mat=mat_beacon,
    )
    beacon_belly.parent = root

    # Main Rotor Mast
    mast = create_cylinder(
        "RotorMast", 0.14, 0.12, 0.64, segs=14, loc=(0, 0.0, 2.48), mat=mat_steel,
    )
    mast.parent = root

    # Articulated MainRotor pivot (origin at mast center for clean Y-axis spin in Three.js)
    main_rotor = bpy.data.objects.new("MainRotor", None)
    bpy.context.scene.collection.objects.link(main_rotor)
    main_rotor.location = (0, 0.0, 2.76)
    main_rotor.parent = root

    hub = create_cylinder(
        "MainRotorHub", 0.28, 0.22, 0.18, segs=14, loc=(0, 0, 0), mat=mat_dark,
    )
    hub.parent = main_rotor
    hub_cap = create_sphere(
        "MainRotorCap", 0.18, segs=12, rings=8, scale=(1.0, 1.0, 0.55), loc=(0, 0, 0.10), mat=mat_yellow,
    )
    hub_cap.parent = main_rotor

    for i in range(4):
        ang = i * (math.pi / 2)
        bx = math.cos(ang) * 1.92
        by = math.sin(ang) * 1.92
        blade = create_box(
            f"MainBlade_{i}", (3.45, 0.24, 0.045),
            loc=(bx, by, 0.02), rot=(0, 0, ang), bevel=0.012, mat=mat_blade,
        )
        blade.parent = main_rotor
        tx = math.cos(ang) * 3.55
        ty = math.sin(ang) * 3.55
        tip = create_box(
            f"MainBladeTip_{i}", (0.42, 0.245, 0.048),
            loc=(tx, ty, 0.02), rot=(0, 0, ang), bevel=0.01, mat=mat_yellow,
        )
        tip.parent = main_rotor

    # Articulated TailRotor pivot (origin at tail rotor hub for clean X-axis spin in Three.js)
    tail_rotor = bpy.data.objects.new("TailRotor", None)
    bpy.context.scene.collection.objects.link(tail_rotor)
    tail_rotor.location = (0.24, 4.58, 2.18)
    tail_rotor.parent = root

    t_hub = create_cylinder(
        "TailRotorHub", 0.10, 0.10, 0.14, segs=10,
        loc=(0, 0, 0), rot=(0, math.pi / 2, 0), mat=mat_steel,
    )
    t_hub.parent = tail_rotor

    for i in range(4):
        ang = i * (math.pi / 2)
        ty = math.cos(ang) * 0.42
        tz = math.sin(ang) * 0.42
        t_blade = create_box(
            f"TailBlade_{i}", (0.035, 0.72, 0.11),
            loc=(0.04, ty, tz), rot=(ang, 0, 0), bevel=0.008, mat=mat_blade,
        )
        t_blade.parent = tail_rotor
        tty = math.cos(ang) * 0.76
        ttz = math.sin(ang) * 0.76
        t_tip = create_box(
            f"TailBladeTip_{i}", (0.038, 0.14, 0.115),
            loc=(0.04, tty, ttz), rot=(ang, 0, 0), bevel=0.006, mat=mat_yellow,
        )
        t_tip.parent = tail_rotor

    finalize_and_export("rescue_helicopter.glb")


if __name__ == "__main__":
    import sys
    only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
    if only == "rescue_helicopter":
        build_rescue_helicopter()
    elif only == "sled_rider":
        build_sled_rider()
    else:
        build_sled_rider()
        build_pine_tree()
        build_gift_box()
        build_turbo_pickup()
        build_finish_arch()
        build_boulder()
        build_rescue_helicopter()
        print("All 7 vibrant AO-shaded GLB models built successfully.")

