import bpy, sys, re
bpy.ops.wm.open_mainfile(filepath=sys.argv[sys.argv.index("--")+1], use_scripts=False)
rx = re.compile(r"uter|ovar|vagin|breast|mamma|female|clitor|labium|labia|uterine|cervix|vulva|placent", re.I)
hits = [(o.name, o.type, o.hide_viewport, len(o.data.polygons) if o.type=='MESH' else -1) for o in bpy.data.objects if rx.search(o.name) and o.type in ('MESH','CURVE') and not re.search(r"\.(j|i|t|s|g)$", o.name)]
print("GEOMETRY HITS", len(hits), hits[:40])
cols = [(c.name, len(c.all_objects), sum(1 for o in c.all_objects if o.type=='MESH' and len(o.data.polygons))) for c in bpy.data.collections if rx.search(c.name)]
print("COLS", cols)
