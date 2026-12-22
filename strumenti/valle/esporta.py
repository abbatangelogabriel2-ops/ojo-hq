# Dai render alle immagini della pagina.
import sys, os, cv2, numpy as np
from componi import componi, leggi
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),"../../public/valle/"); os.makedirs(OUT,exist_ok=True); pref=sys.argv[1] if len(sys.argv)>1 else "f/f"
for v,(w,h) in dict(tel=(960,1920),pc=(1920,1200)).items():
    for nome,modo,q in (("giorno","carta",80),("notte","notte",78)):
        f=f"{pref}_{modo}_{v}.png"
        if not os.path.exists(f): print("manca",f); continue
        im=(componi(modo,v,pref)*255); im=im+np.random.default_rng(1).uniform(-.5,.5,im.shape)      # toglie le bande, non si vede
        im=np.clip(im.round(),0,255).astype(np.uint8)
        if im.shape[1]!=w: im=cv2.resize(im,(w,h),interpolation=cv2.INTER_CUBIC)
        cv2.imwrite(OUT+f"{nome}-{v}.webp",im,[cv2.IMWRITE_WEBP_QUALITY,q]); print(nome,v,os.path.getsize(OUT+f"{nome}-{v}.webp")//1024,"KB")
    f=f"{pref}_quota_{v}.png"
    if os.path.exists(f):
        z=leggi(f)[...,1]; z=cv2.resize(z.astype(np.float32),(w//2,h//2),interpolation=cv2.INTER_AREA); z=cv2.GaussianBlur(z,(0,0),1.1); z=(z-z.min())/(z.max()-z.min())
        cv2.imwrite(OUT+f"quota-{v}.webp",(z*255).round().astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,82]); print("quota",v,os.path.getsize(OUT+f"quota-{v}.webp")//1024,"KB")
# Le testate di REGIA: ritagli della notte, il fiume resta a destra del saluto.
for f,out,(x0,x1,y0,y1),w,q in ((f"{pref}_notte_tel.png","testata.webp",(0,.76,.040,.350),900,80),(f"{pref}_notte_pc.png","testata-pc.webp",(.16,1,0,.50),1700,76)):
    if os.path.exists(f):
        im=np.clip((componi("notte","tel" if "tel" in f else "pc",pref)*255).round(),0,255).astype(np.uint8); H,W=im.shape[:2]; c=im[int(y0*H):int(y1*H),int(x0*W):int(x1*W)]; c=cv2.resize(c,(w,int(c.shape[0]*w/c.shape[1])),interpolation=cv2.INTER_AREA); cv2.imwrite(OUT+out,c,[cv2.IMWRITE_WEBP_QUALITY,q]); print(out,c.shape,os.path.getsize(OUT+out)//1024,"KB")
