# Bagliore del neon e ritagli finali delle icone.   uso: icone_fine.py <entrata.png> <cartella di uscita>
import cv2, numpy as np, sys
im=cv2.imread(sys.argv[1]); h=im.shape[0]; b,g,r=cv2.split(im)
acceso=cv2.threshold(cv2.subtract(g,cv2.max(b,r)),120,255,cv2.THRESH_BINARY)[1]
for s,k in ((h*.012,.34),(h*.05,.42)):
    q=cv2.resize(acceso,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA); q=cv2.resize(cv2.GaussianBlur(q,(0,0),s/4),(h,h),interpolation=cv2.INTER_LINEAR)
    luce=cv2.merge([cv2.multiply(q,.08),q,cv2.multiply(q,.22)]); im=cv2.addWeighted(im,1,luce,k,0)
for n,l in (("icon-512.png",512),("icon-192.png",192),("apple-touch-icon.png",180)): cv2.imwrite(sys.argv[2]+"/"+n,cv2.resize(im,(l,l),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_PNG_COMPRESSION,9])
