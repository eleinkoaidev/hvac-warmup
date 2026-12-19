# Renders the app icon. Run from the project folder:
# blender --background --factory-startup --python art/gauge.py -- public/icon-512.png 512 5.3
# The last two numbers are the picture size and how much to show. A bigger last number leaves more border.
import math
import sys

import bpy

out, size, view = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, color, metallic=0.0, rough=0.4, glow=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    s = m.node_tree.nodes["Principled BSDF"]
    s.inputs["Base Color"].default_value = (*color, 1)
    s.inputs["Metallic"].default_value = metallic
    s.inputs["Roughness"].default_value = rough
    s.inputs["Emission Color"].default_value = (*color, 1)
    s.inputs["Emission Strength"].default_value = glow
    return m


steel = material("steel", (0.55, 0.58, 0.62), 1.0, 0.22)
face = material("face", (0.012, 0.014, 0.018), 0.0, 0.5)
cyan = material("cyan", (0.0, 0.85, 1.0), glow=2.2)
red = material("red", (1.0, 0.08, 0.05), glow=2.0)
yellow = material("yellow", (1.0, 0.75, 0.0), glow=1.6)


def finish(mat, bevel=0.0):
    o = bpy.context.object
    o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = bevel == 0.0
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL")
        b.width = bevel
        b.segments = 4
    return o


bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, -0.5))
finish(material("backdrop", (0.02, 0.022, 0.027), 0.0, 0.6))
bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=2.0, depth=0.5, location=(0, 0, -0.1))
finish(face, 0.05)
bpy.ops.mesh.primitive_torus_add(major_radius=2.05, minor_radius=0.2, major_segments=160, minor_segments=32, location=(0, 0, 0.12))
finish(steel)

# Ticks sweep from lower left (225 degrees) clockwise to lower right (-45 degrees).
count = 19
for i in range(count):
    a = math.radians(225 - 270 * i / (count - 1))
    major = i % 3 == 0
    length = 0.42 if major else 0.24
    r = 1.68 - length / 2
    bpy.ops.mesh.primitive_cube_add(size=1, location=(r * math.cos(a), r * math.sin(a), 0.19), rotation=(0, 0, a))
    bpy.context.object.scale = (length, 0.11 if major else 0.06, 0.05)
    finish(red if i >= 15 else cyan)

a = math.radians(58)
bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.13, radius2=0.02, depth=1.55,
                                location=(0.6 * math.cos(a), 0.6 * math.sin(a), 0.34),
                                rotation=(0, math.radians(90), a))
finish(yellow)
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.27, depth=0.3, location=(0, 0, 0.32))
finish(steel, 0.05)


def light(location, energy, size, color):
    d = bpy.data.lights.new("area", "AREA")
    d.energy, d.size, d.color = energy, size, color
    o = bpy.data.objects.new("area", d)
    o.location = location
    o.rotation_euler = (-o.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(o)


light((-4, 4, 6), 500, 3, (1, 1, 1))
light((5, -3, 4), 300, 2, (0.4, 0.85, 1))
scene.world = bpy.data.worlds.new("world")

cam = bpy.data.cameras.new("cam")
cam.type = "ORTHO"
cam.ortho_scale = float(view)
camera = bpy.data.objects.new("cam", cam)
camera.location = (0, -2.2, 9)
camera.rotation_euler = (-camera.location).to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(camera)
scene.camera = camera

scene.render.engine = "CYCLES"
scene.cycles.samples = 96
scene.cycles.use_denoising = True
scene.view_settings.view_transform = "Standard"
scene.render.resolution_x = scene.render.resolution_y = int(size)
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = bpy.path.abspath(out) if out.startswith("//") else __import__("os").path.abspath(out)
bpy.ops.render.render(write_still=True)
