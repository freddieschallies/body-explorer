import bpy, sys, collections
path = sys.argv[sys.argv.index("--")+1]
bpy.ops.wm.open_mainfile(filepath=path, use_scripts=False)
print("objects", len(bpy.data.objects), "meshes", len(bpy.data.meshes), "collections", len(bpy.data.collections))
types = collections.Counter(o.type for o in bpy.data.objects)
print(types)
def walk(c, d=0, maxd=3):
    n_mesh = sum(1 for o in c.all_objects if o.type=='MESH')
    tris = 0
    print("  "*d + f"[{c.name}] objs={len(c.objects)} all_mesh={n_mesh} children={len(c.children)}")
    if d < maxd:
        for ch in c.children:
            walk(ch, d+1, maxd)
for sc in bpy.data.scenes:
    print("SCENE", sc.name)
    walk(sc.collection)
tot = sum(len(m.polygons) for m in bpy.data.meshes)
print("total polys", tot)
print("materials", len(bpy.data.materials), [m.name for m in bpy.data.materials][:60])
