# コマ絵を60回/秒で見せたときの「1コマごとの変わり方」。段々の再生（いま）と、となりのコマを重ねる再生を比べる
import os,sys,re
import numpy as np
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/item3d/')
S=[('fx-heart',24,6,3.4),('fx-snow-0',24,6,5),('fx-leak-orb',24,6,6),('fx-live-light',24,6,8),('fx-butterfly',24,6,1.5),('fx-stardust',24,6,3),('fx-firework-0',30,6,3),('fx-confetti-pink-sheet',24,6,2.6),('frame-gold-round',30,5,3.6),('frame-rainbow-round',30,5,3.6),('st-gem',36,6,3.6),('st-ryusei',36,6,5),('st-planet',36,6,5),('room-sakura',36,6,4.8),('prop-guitar',36,6,5),('bg-starry-moon',24,6,6),('fx-firework-1',30,6,2.6),('fx-confetti-gold-strip',24,6,3),('frame-crystal-round',30,5,3.6),('st-unicorn',36,6,4.8)]
def cells(name,n,c):
    im=Image.open(f'{R}{name}-loop.webp').convert('RGBA'); r=-(-n//c); s=96
    im=im.resize((c*s,r*s),Image.BOX); a=np.asarray(im).astype(np.float32)/255; a[...,:3]*=a[...,3:]
    return [a[k//c*s:k//c*s+s,k%c*s:k%c*s+s] for k in range(n)]
def over(t,b): return t+b*(1-t[...,3:])
def show(F,u,r):
    n=len(F); k=int(u*n)%n; t=u*n-int(u*n); nx=F[(k+1)%n]
    if r is None: return F[k]
    if r==1: return over(nx*t,F[k]*(1-t)) if k%2==0 else over(F[k]*(1-t),nx*t)
    up=min(1,t/r); dn=min(1,(1-t)/(1-r)) if r<1 else 1.
    if k%2==0: return over(nx*up,F[k]*dn)          # 奇数コマの層（上）が現れる
    up2=min(1,t/(1-r)) if r<1 else 1.; dn2=1-max(0,(t-(1-r))/r)
    return over(F[k]*dn2,nx*up2)
def one(a):
    name,n,c,secs=a; F=cells(name,n,c); N=int(round(secs*60)); out=[name,n/secs]
    m=np.maximum.reduce([f[...,3] for f in F])>.05
    seam=np.abs(F[-1]-F[0])[m].mean(); step=np.mean([np.abs(F[i+1]-F[i])[m].mean() for i in range(n-1)]); out.append(seam/step)
    for r in (None,.6,.7,.8,.9,1):
        P=[show(F,i/N,r)*1 for i in range(N)]; P=[over(p,np.full_like(p,.5)) for p in P]
        d=np.array([np.abs(P[(i+1)%N]-P[i])[m].mean()*255 for i in range(N)]); A=np.array([p[m].mean() for p in P]); out+= [d.max(), d.std()/d.mean()]
    return out
if __name__=='__main__':
    with ProcessPoolExecutor() as ex:
        print('name fps seam | (最大, ばらつき) 段々 / 重ねる割合 .6 .7 .8 .9 / 光の絵の入れ替え (1回の表示での変化の最大) ')
        for o in ex.map(one,S): print(o[0].ljust(24),*[f'{x:6.2f}' for x in o[1:]])
