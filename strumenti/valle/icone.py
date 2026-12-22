# Le icone delle app: una forma scavata in sette fogli di carta scura, con la luce dell'Adda sul fondo.
# REGIA è la R, RADAR sono i cerchi del quadrante con un segnale acceso, VOCE è l'onda della voce.   uso: icone.py <regia|radar|voce> <lato> <campioni> <uscita.png>
import bpy, sys, json, math, os, numpy as np
from mathutils import Vector
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import unary_union
from shapely import affinity
quale,LATO,SPP,OUT=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),os.path.abspath(sys.argv[4])
N,DZ,TH=7,.17,.085
def lettera(c,alta):
    P=None
    for r in sorted((Polygon(x).buffer(0) for x in json.load(open("lettere.json"))[c]),key=lambda q:-q.area): P=r if P is None else P.symmetric_difference(r)
    P=P.buffer(13,join_style=1); a,b,cc,d=P.bounds; k=alta/(d-b); return affinity.translate(affinity.scale(P,k,k,origin=(0,0)),-(a+cc)/2*k,-(b+d)/2*k)
if quale=="regia": luci,passo=lettera("R",5.0),.27
elif quale=="radar":
    anello=lambda r,s:Point(0,0).buffer(r+s/2,128).difference(Point(0,0).buffer(r-s/2,128))
    a=math.radians(38); luci,passo=unary_union([anello(2.45,.30),anello(1.36,.30),Point(0,0).buffer(.44,96),Point(2.45*math.cos(a),2.45*math.sin(a)).buffer(.56,96)]),.22
else: luci,passo=unary_union([LineString([(x,-h),(x,h)]).buffer(.33,32) for x,h in zip((-2.3,-1.15,0,1.15,2.3),(.55,1.55,2.35,1.15,.4))]),.22
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine="CYCLES"; sc.cycles.device="CPU"; sc.cycles.samples=SPP; sc.cycles.use_denoising=True; sc.cycles.denoiser="OPENIMAGEDENOISE"; sc.cycles.diffuse_bounces=6; sc.cycles.max_bounces=8; sc.cycles.sample_clamp_indirect=8
sc.render.resolution_x=sc.render.resolution_y=LATO; sc.view_settings.view_transform="Standard"; sc.render.image_settings.file_format="PNG"
def mat(nome,col=None,forza=0):
    m=bpy.data.materials.new(nome); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); o=n.new("ShaderNodeOutputMaterial")
    if forza:
        e=n.new("ShaderNodeEmission"); e.inputs[0].default_value=(.0409,1,.007,1); p=n.new("ShaderNodeLightPath"); x=n.new("ShaderNodeMix"); x.data_type="FLOAT"; x.inputs[2].default_value=forza; x.inputs[3].default_value=1; l.new(p.outputs["Is Camera Ray"],x.inputs[0]); l.new(x.outputs[0],e.inputs[1]); l.new(e.outputs[0],o.inputs[0])
    else:
        b=n.new("ShaderNodeBsdfPrincipled"); b.inputs["Base Color"].default_value=(*col,1); b.inputs["Roughness"].default_value=.7; b.inputs["Specular IOR Level"].default_value=.3; l.new(b.outputs[0],o.inputs[0])
    return m
mc,mn=mat("carta",(.040,.046,.032)),mat("neon",forza=34.)
def foglio(nome,P,z,m,sp):
    c=bpy.data.curves.new(nome,"CURVE"); c.dimensions="2D"; c.fill_mode="BOTH"; c.extrude=sp/2; c.bevel_depth=.012 if m is mc else 0; c.bevel_resolution=2
    for g in (P.geoms if hasattr(P,"geoms") else [P]):
        for r in [g.exterior,*g.interiors]:
            q=np.array(r.coords)[:-1]; s=c.splines.new("POLY"); s.points.add(len(q)-1); s.points.foreach_set("co",np.c_[q,np.zeros(len(q)),np.ones(len(q))].ravel()); s.use_cyclic_u=True
    o=bpy.data.objects.new(nome,c); o.location.z=z; c.materials.append(m); sc.collection.objects.link(o)
Q=box(-14,-14,14,14)
foglio("luce",luci.buffer(.12),0,mn,.02)
for i in range(N):
    buco=luci.buffer(passo*i*(1+.05*i),join_style=1).simplify(.004)
    foglio(f"f{i}",Q.difference(buco),(i+1)*DZ,mc,TH)
w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes["Background"]; bg.inputs[0].default_value=(.85,1,.86,1); bg.inputs[1].default_value=.10
su=bpy.data.lights.new("sole","SUN"); su.energy=2.1; su.angle=math.radians(9); su.color=(.95,1,.90); so=bpy.data.objects.new("sole",su); al,az=math.radians(30),math.radians(140); so.rotation_euler=Vector((math.cos(az)*math.cos(al),math.sin(az)*math.cos(al),math.sin(al))).to_track_quat("Z","Y").to_euler(); sc.collection.objects.link(so)
cam=bpy.data.cameras.new("c"); cam.type="PERSP"; cam.lens=95; co=bpy.data.objects.new("c",cam); co.location=(0,-3.2,24.3); co.rotation_euler=(Vector((0,.06,.5))-Vector(co.location)).to_track_quat("-Z","Y").to_euler(); sc.collection.objects.link(co); sc.camera=co
sc.render.filepath=OUT; bpy.ops.render.render(write_still=True)
