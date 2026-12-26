import bpy, sys, json, re
from mathutils import geometry
args = sys.argv[sys.argv.index("--")+1:]
bpy.ops.wm.open_mainfile(filepath=args[0], use_scripts=False)
col = bpy.data.collections["5: Cardiovascular system"]
out = {}; meshes = []
for o in col.objects:
    if o.hide_viewport or re.search(r"\.(j|i|t|s|g)$", o.name): continue
    mat = o.active_material.name if o.active_material else None
    if o.type == "MESH":
        if len(o.data.polygons): meshes.append([o.name, mat, len(o.data.vertices)])
        continue
    if o.type != "CURVE": continue
    mw = o.matrix_world
    lines = []
    for sp in o.data.splines:
        pts = []
        if sp.type == "BEZIER":
            bp = sp.bezier_points
            for i in range(len(bp) - 1):
                seg = geometry.interpolate_bezier(bp[i].co, bp[i].handle_right, bp[i+1].handle_left, bp[i+1].co, 5)
                pts += [mw @ p for p in seg[:-1]]
            if len(bp): pts.append(mw @ bp[-1].co)
        else:
            pts = [mw @ p.co.xyz for p in sp.points]
        if len(pts) >= 2:
            lines.append([[round(p.x, 4), round(p.z, 4), round(-p.y, 4)] for p in pts])   # to Y-up
    if lines:
        out[o.name] = {"mat": mat, "r": round(o.data.bevel_depth * max(abs(s) for s in o.scale), 5), "lines": lines, "hooks": sum(1 for m in o.modifiers if m.type == "HOOK")}
json.dump({"curves": out, "meshes": meshes}, open(args[1], "w"))
print("curves", len(out), "meshes", len(meshes), "multi-spline", sum(1 for v in out.values() if len(v["lines"]) > 1), "hooked", sum(1 for v in out.values() if v["hooks"]))
