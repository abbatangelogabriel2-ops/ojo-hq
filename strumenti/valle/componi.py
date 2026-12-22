import cv2, numpy as np, sys
def lin(x): return np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4)
def srgb(x): x=np.clip(x,0,1); return np.where(x<=.0031308,x*12.92,1.055*x**(1/2.4)-.055)
PAPER=np.array([230,238,241])/255.; BUIO=np.array([24,31,29])/255.; FONDO=np.array([14,18,16])/255.   # BGR
def leggi(f):
    im=cv2.imread(f,cv2.IMREAD_UNCHANGED).astype(np.float64); return im[...,:3]/(65535. if im.max()>255 else 255.)
def alone(im,s,k):      # il bagliore del neon: solo dalle parti verdi accese
    m=np.clip(im[...,1]-np.maximum(im[...,0],im[...,2])*1.05-.25,0,1); g=sum(cv2.GaussianBlur(m,(0,0),s*f) for f in (1,2.6,6))/3; return g[...,None]*np.array([.08,1.,.22])*k
def componi(modo,v,pref=""):
    im=leggi(f"{pref}_{modo}_{v}.png"); n=leggi(f"{pref}_nebbia_{v}.png")[...,:1]; h,w=im.shape[:2]
    lo,hi=(np.percentile(n,8),np.percentile(n,99.5)); d=np.clip((n-lo)/(hi-lo),0,1)
    if modo=="carta":
        verde=np.clip((im[...,1:2]-np.maximum(im[...,:1],im[...,2:3]))*2.2,0,1)
        cont=PAPER*np.clip(im/PAPER,0,1.2)**1.28; im2=cont*(1-verde)+im*verde          # ombre un po' più decise; la carta piena resta del colore della pagina
        a=.66*d**2.2*(1-.75*verde); out=im2*(1-a)+PAPER*a; out=1-(1-out)*(1-alone(im,w*.006,.55))**.5
    else:
        a=.86*d**1.7; out=im*(1-a)+FONDO*a; out=out+alone(im,w*.008,.95)
    return np.clip(out,0,1)
if __name__=="__main__":
    a=[componi(m,"tel","t") for m in ("carta","notte")]; b=[componi(m,"pc","t") for m in ("carta","notte")]; B=np.vstack(b); H=a[0].shape[0]; B=cv2.resize(B,(int(B.shape[1]*H/B.shape[0]),H),interpolation=cv2.INTER_AREA)
    cv2.imwrite("t.jpg",(np.hstack(a+[B])*255).round().astype(np.uint8),[1,93])
