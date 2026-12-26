import bpy, sys, json, os, re, time
args = sys.argv[sys.argv.index("--")+1:]
path, outdir = args[0], args[1]
only = args[2:] if len(args) > 2 else None
bpy.ops.wm.open_mainfile(filepath=path, use_scripts=False)
sc = bpy.data.scenes[0]
vl = sc.view_layers[0]
print("gltf op:", hasattr(bpy.ops.export_scene, "gltf"))

SYSTEMS = {
 "1: Skeletal system": "skeleton",
 "2: Muscular insertions": "insertions",
 "3: Joints": "joints",
 "4: Muscular system": "muscles",
 "5: Cardiovascular system": "cardio",
 "6: Lymphoid organs": "lymph",
 "7: Nervous system & Sense organs": "nervous",
 "8: Visceral systems": "organs",
 "9: Regions of human body": "skin",
}
SKIP_SUFFIX = re.compile(r"\.(j|i|t|s)$")

def group_path(o):
    p = []
    cur = o.parent
    while cur is not None:
        n = cur.name
        if n.endswith(".g"):
            p.append(n[:-2])
        elif cur.type in ("MESH","CURVE") and not n.endswith((".j",".t",".s",".i")):
            p.append(n)
        cur = cur.parent
    return p

def clean_name(n):
    side = None
    m = re.search(r"\.(l|r)$", n)
    if m:
        side = "left" if m.group(1) == "l" else "right"
        n = n[:-2]
    m = re.search(r"\.([oe])(\d*)([lr])$", n)
    if m:
        side = "left" if m.group(3) == "l" else "right"
        kind = "origin" if m.group(1) == "o" else "insertion"
        n = n[:m.start()] + " (" + kind + ")"
    return n, side

def text_for(name):
    base = re.sub(r"\.(l|r|g)$", "", name)
    base = re.sub(r"\.[oe]\d*[lr]$", "", base)
    t = bpy.data.texts.get(base)
    if t is None: return None
    s = t.as_string().strip()
    return s or None

meta = {}
os.makedirs(outdir, exist_ok=True)
for cname, key in SYSTEMS.items():
    if only and key not in only: continue
    t0 = time.time()
    col = bpy.data.collections[cname]
    for o in bpy.data.objects:
        try: o.select_set(False)
        except Exception: pass
    picked = []
    for o in col.objects:
        if o.type not in ("MESH", "CURVE"): continue
        if SKIP_SUFFIX.search(o.name): continue
        if o.hide_viewport or o.hide_get(): continue
        if o.type == "MESH" and len(o.data.polygons) == 0: continue
        if o.name.endswith(".g") : continue
        # tame subdivision so file size stays sane
        base = len(o.data.polygons) if o.type == "MESH" else 0
        for m in o.modifiers:
            if m.type == "SUBSURF":
                if base > 1500 or key == "insertions": m.show_viewport = False
                else: m.levels = min(m.levels, 2 if base < 300 else 1)
            if m.type in ("BOOLEAN", "WIREFRAME"):
                m.show_viewport = False
        if o.type == "CURVE":
            o.data.resolution_u = min(o.data.resolution_u, 6)
            o.data.bevel_resolution = min(o.data.bevel_resolution, 2)
        try:
            o.select_set(True)
        except Exception as e:
            continue
        if not o.select_get(): continue
        picked.append(o)
    items = []
    for o in picked:
        nm, side = clean_name(o.name)
        mat = o.active_material
        col_rgba = list(mat.diffuse_color) if mat else None
        items.append({
            "id": o.name, "name": nm, "side": side, "sys": key,
            "path": group_path(o),
            "tags": [c.name for c in o.users_collection if c.name != cname],
            "mat": mat.name if mat else None,
            "col": [round(x,3) for x in col_rgba] if col_rgba else None,
            "def": text_for(o.name),
        })
    meta[key] = items
    out = os.path.join(outdir, key + ".raw.glb")
    bpy.ops.export_scene.gltf(
        filepath=out, export_format="GLB", use_selection=True,
        export_apply=True, export_animations=False, export_skins=False,
        export_morph=False, export_texcoords=False, export_materials="EXPORT",
        export_image_format="NONE", export_cameras=False, export_lights=False,
        export_yup=True, export_extras=False,
    )
    print(f"{key}: {len(picked)} objects -> {os.path.getsize(out)/1e6:.1f} MB in {time.time()-t0:.0f}s", flush=True)
with open(os.path.join(outdir, "meta.json" if not only else "meta_%s.json" % "_".join(only)), "w") as f:
    json.dump(meta, f)
