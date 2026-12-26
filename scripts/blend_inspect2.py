import bpy, sys, collections
path = sys.argv[sys.argv.index("--")+1]
bpy.ops.wm.open_mainfile(filepath=path, use_scripts=False)
sc = bpy.data.scenes[0]
for c in sc.collection.children:
    if c.name.startswith("Bonus"): continue
    objs = list(c.objects)
    t = collections.Counter(o.type for o in objs)
    polys = sum(len(o.data.polygons) for o in objs if o.type=='MESH')
    hid = sum(1 for o in objs if o.hide_viewport or o.hide_get() if True) if False else sum(1 for o in objs if o.hide_viewport)
    mods = collections.Counter(m.type for o in objs for m in o.modifiers)
    print(f"\n== {c.name}: {dict(t)} polys={polys} hide_viewport={hid} mods={dict(mods)}")
    import random
    random.seed(1)
    for o in random.sample(objs, min(14,len(objs))):
        mat = o.active_material.name if getattr(o,'active_material',None) else None
        np_ = len(o.data.polygons) if o.type=='MESH' else '-'
        print(f"   {o.type:5} {o.name!r:60} parent={o.parent.name if o.parent else None!r} mat={mat} polys={np_}")
# biggest meshes
big = sorted([o for o in bpy.data.objects if o.type=='MESH'], key=lambda o:-len(o.data.polygons))[:15]
print("\nBIGGEST")
for o in big: print("  ", o.name, len(o.data.polygons), [c.name for c in o.users_collection])
# scene bounds
import mathutils
mn=[1e9]*3; mx=[-1e9]*3
for o in sc.collection.children[0].objects:
    if o.type!='MESH': continue
    for corner in o.bound_box:
        w = o.matrix_world @ mathutils.Vector(corner)
        for i in range(3):
            mn[i]=min(mn[i],w[i]); mx[i]=max(mx[i],w[i])
print("skeleton bounds", mn, mx)
# sample font object
f = [o for o in bpy.data.objects if o.type=='FONT'][:5]
for o in f: print("FONT", o.name, repr(o.data.body), o.parent.name if o.parent else None)
# text blocks (definitions?)
print("texts", len(bpy.data.texts), [t.name for t in bpy.data.texts][:20])
