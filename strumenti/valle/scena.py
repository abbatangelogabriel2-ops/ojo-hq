# La valle di carta in Blender: fogli tagliati sulle curve di livello vere, un tubo al neon al posto dell'Adda.
# uso: scena.py <carta|notte> <vista> <largh> <alt> <campioni> <uscita.png> [passo: colore|quota|fiume]
import bpy, pickle, math, sys, numpy as np, json
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
modo,vista,W,H,SPP,OUT=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),sys.argv[6]; passo=sys.argv[7] if len(sys.argv)>7 else "colore"
G=pickle.load(open("geo.pkl","rb")); DZ,TH,U=.33,.055,10.
X=lambda p:np.c_[(p[:,0]-30)/U,-(p[:,1]-150)/U]
VISTE={ # occhio, bersaglio, focale mm (sensore 36), rotazione
 "tel":dict(occhio=(14.,-51.,38.),mira=(33.4,-26.2,1.2),mm=66,sy=-.50),
 "pc":dict(occhio=(24.5,-74.,44.),mira=(26.5,-27.2,1.),mm=52,sy=-.12),
}
VISTE.update(json.load(open("viste.json")) if __import__("os").path.exists("viste.json") else {})
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
sc.render.engine="CYCLES"; sc.cycles.device="CPU"; sc.cycles.samples=SPP; sc.cycles.use_denoising=passo=="colore"; sc.cycles.denoiser="OPENIMAGEDENOISE"; sc.cycles.max_bounces=6; sc.cycles.diffuse_bounces=5; sc.cycles.glossy_bounces=2; sc.cycles.transparent_max_bounces=2; sc.cycles.sample_clamp_indirect=6; sc.cycles.use_adaptive_sampling=True; sc.cycles.adaptive_threshold=.012
sc.render.resolution_x=W; sc.render.resolution_y=H; sc.render.resolution_percentage=100; sc.render.film_transparent=False; sc.render.threads_mode="AUTO"
sc.view_settings.view_transform="Standard"; sc.view_settings.look="None"; sc.render.image_settings.file_format="PNG"; sc.render.image_settings.color_depth="16"
buio=modo=="notte"
def mat(nome,fn):
    m=bpy.data.materials.new(nome); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); o=n.new("ShaderNodeOutputMaterial"); s=fn(n,l); l.new(s,o.inputs[0]); return m
def carta(col,ruv,spec):
    def f(n,l):
        b=n.new("ShaderNodeBsdfPrincipled"); b.inputs["Base Color"].default_value=(*col,1); b.inputs["Roughness"].default_value=ruv; b.inputs["Specular IOR Level"].default_value=spec; return b.outputs[0]
    return f
def neon(n,l):
    e=n.new("ShaderNodeEmission"); e.inputs[0].default_value=(.0409,1,.007,1); p=n.new("ShaderNodeLightPath"); m=n.new("ShaderNodeMix"); m.data_type="FLOAT"; m.inputs[2].default_value=NEON; m.inputs[3].default_value=1.0; l.new(p.outputs["Is Camera Ray"],m.inputs[0]); a=n.new("ShaderNodeAttribute"); a.attribute_name="lungo"; r=n.new("ShaderNodeMapRange"); r.interpolation_type="SMOOTHSTEP"; r.inputs[1].default_value=.0; r.inputs[2].default_value=.085; k=n.new("ShaderNodeMath"); k.operation="MULTIPLY"; l.new(a.outputs["Fac"],r.inputs[0]); l.new(r.outputs[0],k.inputs[0]); l.new(m.outputs[0],k.inputs[1]); l.new(k.outputs[0],e.inputs[1]); return e.outputs[0]
def quota(n,l):
    g=n.new("ShaderNodeNewGeometry"); s=n.new("ShaderNodeSeparateXYZ"); m=n.new("ShaderNodeMapRange"); m.inputs[1].default_value=-DZ; m.inputs[2].default_value=DZ*len(G["fogli"]); e=n.new("ShaderNodeEmission"); l.new(g.outputs["Position"],s.inputs[0]); l.new(s.outputs[2],m.inputs[0]); l.new(m.outputs[0],e.inputs[0]); return e.outputs[0]
def lungo(n,l):
    a=n.new("ShaderNodeAttribute"); a.attribute_name="lungo"; e=n.new("ShaderNodeEmission"); l.new(a.outputs["Fac"],e.inputs[0]); return e.outputs[0]
def nero(n,l): e=n.new("ShaderNodeEmission"); e.inputs[0].default_value=(0,0,0,1); return e.outputs[0]
NEON=70. if buio else 15.
if passo=="quota": mc=mat("q",quota); mn=mc
elif passo=="nebbia":
    def neb(n,l):
        c=n.new("ShaderNodeCameraData"); m=n.new("ShaderNodeMapRange"); m.inputs[1].default_value=v0["vicino"]; m.inputs[2].default_value=v0["lontano"]; e=n.new("ShaderNodeEmission"); l.new(c.outputs["View Distance"],m.inputs[0]); l.new(m.outputs[0],e.inputs[0]); return e.outputs[0]
    v0=dict(vicino=30.,lontano=110.); mc=mat("nb",neb); mn=mc
elif passo=="fiume": mc=mat("k",nero); mn=mat("l",lungo)
else:
    mc=mat("carta",carta((.030,.034,.024) if buio else (.885,.862,.80),.62 if buio else .95,.35 if buio else .1)); mn=mat("neon",neon)
if passo!="colore": sc.view_settings.view_transform="Raw"; sc.cycles.samples=16; sc.cycles.use_adaptive_sampling=False
# i fogli
for i,(L,parti) in enumerate(G["fogli"]):
    c=bpy.data.curves.new(f"foglio{i}","CURVE"); c.dimensions="2D"; c.fill_mode="BOTH"; c.extrude=TH/2; c.bevel_depth=.006; c.bevel_resolution=1; c.resolution_u=1
    for est,buchi in parti:
        for r in [est,*buchi]:
            q=X(r[:-1]); s=c.splines.new("POLY"); s.points.add(len(q)-1); s.points.foreach_set("co",np.c_[q,np.zeros(len(q)),np.ones(len(q))].ravel()); s.use_cyclic_u=True
    o=bpy.data.objects.new(c.name,c); o.location.z=(i+1)*DZ; c.materials.append(mc); sc.collection.objects.link(o)
# il tavolo
me=bpy.data.meshes.new("tavolo"); me.from_pydata([(-90,-120,-.02),(150,-120,-.02),(150,90,-.02),(-90,90,-.02)],[],[(0,1,2,3)]); me.materials.append(mc); sc.collection.objects.link(bpy.data.objects.new("tavolo",me))
# il neon
def tubo(p,r,nome,z,t0=0.,t1=1.):
    q=X(p); n=len(q); T=np.gradient(q,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; N=np.c_[-T[:,1],T[:,0]]; K=12; V=[]; F=[]; A=[]
    for i in range(n):
        for k in range(K):
            a=2*math.pi*k/K; V.append((q[i,0]+N[i,0]*r*math.cos(a),q[i,1]+N[i,1]*r*math.cos(a),z[i]+r*math.sin(a))); A.append(t0+(t1-t0)*i/(n-1))
    for i in range(n-1):
        for k in range(K): F.append((i*K+k,i*K+(k+1)%K,(i+1)*K+(k+1)%K,(i+1)*K+k))
    m=bpy.data.meshes.new(nome); m.from_pydata(V,[],F); at=m.attributes.new("lungo","FLOAT","POINT"); at.data.foreach_set("value",np.array(A,np.float32)); m.materials.append(mn); m.shade_smooth(); sc.collection.objects.link(bpy.data.objects.new(nome,m))
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
zs=np.searchsorted(np.array(G["livelli"]),G["quota"])*DZ; zs=gaussian_filter1d(maximum_filter1d(zs,31),13)+TH/2+.075*.9
tubo(G["adda"],.075,"adda",zs)
# la luce
w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes["Background"]; bg.inputs[0].default_value=(.75,.82,.74,1) if not buio else (.55,.75,.60,1); bg.inputs[1].default_value=(.42 if not buio else .16) if passo=="colore" else 0
def area(pos,mira,lato,pot,col=(1,1,1)):
    a=bpy.data.lights.new("a","AREA"); a.size=lato; a.energy=pot; a.color=col; o=bpy.data.objects.new("a",a); o.location=pos; o.rotation_euler=(Vector(mira)-Vector(pos)).to_track_quat("-Z","Y").to_euler(); sc.collection.objects.link(o)
v=VISTE[vista]
# Un sole morbido e un cielo: i piani dei fogli prendono tutti la stessa luce, quindi hanno lo stesso colore della pagina e ci sfumano dentro.
if passo=="colore":
    al,az=math.radians(26 if buio else 35),math.radians(v.get("az",150)); su=bpy.data.lights.new("sole","SUN"); su.angle=math.radians(7 if buio else 20); cielo=.07 if buio else .43; tot=.375 if buio else .99
    su.energy=(tot-cielo)*math.pi/math.sin(al); su.color=(.95,1,.90) if buio else (1,.985,.955); so=bpy.data.objects.new("sole",su); d=Vector((math.cos(az)*math.cos(al),math.sin(az)*math.cos(al),math.sin(al))); so.rotation_euler=d.to_track_quat("Z","Y").to_euler(); sc.collection.objects.link(so); bg.inputs[0].default_value=(.85,1,.86,1) if buio else (.97,1,1,1); bg.inputs[1].default_value=cielo
cam=bpy.data.cameras.new("c"); cam.lens=v["mm"]; cam.sensor_width=36; cam.sensor_fit="HORIZONTAL"; cam.shift_x=v.get("sx",0); cam.shift_y=v.get("sy",0); cam.clip_end=500; co=bpy.data.objects.new("c",cam); co.location=v["occhio"]; co.rotation_euler=(Vector(v["mira"])-Vector(v["occhio"])).to_track_quat("-Z","Y").to_euler(); co.rotation_euler.rotate_axis("Z",math.radians(v.get("rot",0))); sc.collection.objects.link(co); sc.camera=co
bpy.context.view_layer.update()
pos={}
for k,(x,y) in G["P"].items():
    q=X(np.array([[x,y]],float))[0]; h=world_to_camera_view(sc,co,Vector((q[0],q[1],.15))); pos[k]=[round(h.x,4),round(1-h.y,4)]
json.dump(pos,open(OUT.rsplit(".",1)[0]+".json","w"))
sc.render.filepath=OUT if OUT.startswith("/") else "//"+OUT; sc.render.filepath=__import__("os").path.abspath(OUT)
bpy.ops.render.render(write_still=True); print(pos)
