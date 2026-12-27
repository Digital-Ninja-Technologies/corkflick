import numpy as np,cv2,sys,os
from PIL import Image,ImageDraw,ImageFont
from scipy.ndimage import gaussian_filter as gf, map_coordinates
from concurrent.futures import ProcessPoolExecutor
# Paints every ground, wall and prop texture. Usage: python3 source/tex.py [names]
# Set OUT to the folder to write to, and FONTS to a folder holding the .ttf files named in font().
O=os.environ.get('OUT','tex')+'/'; FONTS=os.environ.get('FONTS','.')
def fbm(h,w,b,seed,lo=0):
    r=np.random.default_rng(seed);f=np.fft.rfft2(r.standard_normal((h,w)).astype(np.float32))
    fy=np.fft.fftfreq(h)[:,None]*h;fx=np.fft.rfftfreq(w)[None]*w;k=np.sqrt(fy**2+fx**2);k[0,0]=1
    a=k**(-b);a[k<lo]=0;a[0,0]=0
    n=np.fft.irfft2(f*a,s=(h,w));return (n/n.std()).astype(np.float32)
def hexc(s):return np.array([int(s[i:i+2],16) for i in(1,3,5)],np.float32)/255
def mixc(img,c,m):
    c=hexc(c) if isinstance(c,str) else c;m=np.clip(m,0,1)[...,None];return img*(1-m)+c*m
def sm(x,a,b):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def stones(h,w,n,rmin,rmax,seed,cols,wrap=True,power=3):
    """scatter little stones. returns colour, height, mask"""
    r=np.random.default_rng(seed);C=np.zeros((h,w,3),np.float32);H=np.zeros((h,w),np.float32);M=np.zeros((h,w),np.float32)
    for i in range(n):
        R=rmin+(rmax-rmin)*r.random()**power;x,y=r.random()*w,r.random()*h;k=int(R*1.5)+2
        X=np.arange(int(x)-k,int(x)+k+1);Y=np.arange(int(y)-k,int(y)+k+1);dx=X-x;dy=(Y-y)[:,None];a=np.arctan2(dy,dx);p=r.random(4)*6.28;e=r.random()*.35
        t=r.random()*3.14;u=dx*np.cos(t)+dy*np.sin(t);v=(-dx*np.sin(t)+dy*np.cos(t))*(1+e);d=np.sqrt(u*u+v*v)/(R*(1+.1*np.sin(2*a+p[0])+.08*np.sin(3*a+p[1])+.05*np.sin(5*a+p[2])))
        z=np.sqrt(np.clip(1-d*d,0,1))*R*.8;m=np.clip((1-d)*R/1.2,0,1)
        if wrap: X=X%w;Y=Y%h
        else:
            ox=(X>=0)&(X<w);oy=(Y>=0)&(Y<h);X=X[ox];Y=Y[oy];z=z[np.ix_(oy,ox)];m=m[np.ix_(oy,ox)]
        ix=np.ix_(Y,X);c=hexc(cols[r.integers(len(cols))])*(.8+.4*r.random())
        C[ix]=C[ix]*(1-m[...,None])+c*m[...,None];H[ix]=np.maximum(H[ix],z);M[ix]=np.maximum(M[ix],m)
    return C,H,M
def normal(H,s):
    gx=(np.roll(H,-1,1)-np.roll(H,1,1))*s/2;gy=(np.roll(H,-1,0)-np.roll(H,1,0))*s/2
    n=np.dstack([-gx,gy,np.ones_like(H)]);n/=np.linalg.norm(n,axis=2,keepdims=True);return n*.5+.5
def ao(H,s,k):return np.clip(1-np.clip(gf(H,s,mode='wrap')-H,0,None)*k,.45,1)
def save(n,img,q=86):Image.fromarray((np.clip(img,0,1)*255).astype(np.uint8)).save(O+n+'.webp',quality=q,method=4)
P=29.257;W,H_=2048,1404   # floor: 70 x 48 cm, corner at -5,-5
def lines(kind,seed,wob):
    """distance to the nearest pitch marking, in cm"""
    s=np.full((H_*1,W),255,np.uint8);r=np.random.default_rng(seed);q=lambda x,y:(int((x+5)*P*16),int((y+5)*P*16))
    def pl(pts):cv2.polylines(s,[np.array([q(*p) for p in pts],np.int32)],False,0,1,cv2.LINE_8,4)
    def ln(a,b,x,y):
        n=max(8,int((abs(x-a)+abs(y-b))/1.2));t=np.linspace(0,1,n);p,k=r.random(2)*6
        pl([(a+(x-a)*i+wob*np.sin(i*9+p)*(y!=b)+wob*.4*np.sin(i*31+k)*(y!=b),b+(y-b)*i+wob*np.sin(i*7+k)*(x!=a)+wob*.4*np.sin(i*27+p)*(x!=a)) for i in t])
    ln(0,0,60,0);ln(60,0,60,38);ln(60,38,0,38);ln(0,38,0,0);ln(30,0,30,38)
    for x,b in((0,8),(60,52)):ln(x,9,b,9);ln(b,9,b,29);ln(b,29,x,29)
    a=np.linspace(0,6.2832,90);pl([(30+np.cos(i)*(6+wob*np.sin(3*i)),19+np.sin(i)*(6+wob*np.cos(2*i))) for i in a]);cv2.circle(s,(int(35*P),int(24*P)),int(.35*P),0,-1)
    return cv2.distanceTransform(s,cv2.DIST_L2,5)/P
def crack(h,w,seed,n,ln):
    r=np.random.default_rng(seed);s=np.zeros((h,w),np.uint8)
    for i in range(n):
        x,y,a0=r.random()*w,r.random()*h,r.random()*6.28;a=a0
        for j in range(int(ln*(.5+r.random()))):
            a=a0+(a-a0)*.86+(r.random()-.5)*1.2;l=6+r.random()*12;x2,y2=x+np.cos(a)*l,y+np.sin(a)*l;cv2.line(s,(int(x),int(y)),(int(x2),int(y2)),255,1 if r.random()<.6 else 2,cv2.LINE_AA)
            if r.random()<.05:
                b,xx,yy=a+(1 if r.random()<.5 else -1),x2,y2
                for k in range(int(ln*.4)):b+=(r.random()-.5);xn,yn=xx+np.cos(b)*9,yy+np.sin(b)*9;cv2.line(s,(int(xx),int(yy)),(int(xn),int(yn)),200,1,cv2.LINE_AA);xx,yy=xn,yn
            x,y=x2,y2
    return s.astype(np.float32)/255
def warp(a,dx,dy):
    y,x=np.mgrid[0:a.shape[0],0:a.shape[1]].astype(np.float32);return cv2.remap(a,x+dx,y+dy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
def edge(h=H_,w=W):
    y,x=np.mgrid[0:h,0:w];return np.minimum(np.minimum(x,w-x),np.minimum(y,h-y)).astype(np.float32)/P
def fin(n,c,H,s,rough,aok=.35):
    save('f-'+n,c*ao(H,5,aok)[...,None],80);nm=normal(H,s);save('n-'+n,cv2.resize(nm.astype(np.float32),(1024,702),interpolation=cv2.INTER_AREA),80);save('r-'+n,np.dstack([rough*0+1,rough,rough*0]),70)

def street():
    h,w=H_,W;big,mid,fine=fbm(h,w,1.7,1),fbm(h,w,1.15,2),fbm(h,w,.35,3,40)
    c=np.ones((h,w,3),np.float32)*hexc('#9d968a');c*=(1+.05*big+.035*mid+.05*fine)[...,None]
    c=mixc(c,'#6d665c',sm(big*.6+mid*.4,.6,2.2)*.45);c=mixc(c,'#c0b8a8',sm(-big,.6,2.2)*.35)
    H=.35*fine+.7*mid
    # worn places show the gravel in the mix
    C,S,M=stones(h,w,5200,2.5,11,5,['#8a8278','#b3a695','#6f675f','#a08a74','#c9bfae','#7d6a5a'],False,2.2)
    wear=sm(fbm(h,w,1.5,6)+.25*mid,.5,1.1);m=M*wear;c=c*(1-m[...,None])+C*m[...,None];H=H*(1-.5*wear)-wear*1.6+S*.5*wear
    k=crack(h,w,8,9,55);kk=gf(k,.7);c*=(1-.78*np.clip(kk*1.6,0,1))[...,None];H-=gf(k,1.1)*9
    for x in(13.2,46.8):
        X=int((x+5)*P);g=np.exp(-((np.arange(w)-X)/3.2)**2)[None]*(1+.12*mid);c*=(1-.6*np.clip(g,0,1))[...,None];H-=g*7
    # red dust blown in from the yard, thickest at the edge and in the cracks
    d=sm(-edge()/5.5+.55*fbm(h,w,1.4,9)+.55,.1,1.25)*.62+sm(gf(k,5),.03,.3)*.35;dn=np.clip(d*(1+.5*fine*.4),0,.82);c=mixc(c,hexc('#a9572f')*(1+.05*fine[...,None]),dn);H=H*(1-.5*dn)
    # old water and oil marks
    y,x=np.mgrid[0:h,0:w];a=np.sqrt((x-1500)**2+((y-1050)*1.1)**2)+45*fbm(h,w,1.8,12);c=mixc(c,'#4d443b',(sm(-a,-210,-120)*.26+np.exp(-((a-205)/9)**2)*.22))
    dl=lines('c',3,.1)+.05*mid*.6;ch=sm(-dl,-.3,-.1)*sm(H*.35+.6*fine+.5*mid,-1.6,.5);c=mixc(c,'#f7f2e6',ch*.93);smear=sm(-dl,-1.1,0)*.13*np.clip(1+mid,0,2);c=mixc(c,'#efe9dc',smear)
    fin('street',c,H,.35,np.clip(.86+.05*mid-.1*wear,0,1))
def school():
    h,w=H_,W;big,mid,fine=fbm(h,w,1.7,21),fbm(h,w,1.1,22),fbm(h,w,.3,23,50)
    c=np.ones((h,w,3),np.float32)*hexc('#8f9189');c*=(1+.045*big+.03*mid+.045*fine)[...,None];H=.3*fine+.5*mid
    # screeded in panels
    for x in(2,16,30,44,58):
        X=int((x+5)*P);g=np.exp(-((np.arange(w)-X)/2.6)**2)[None];c*=(1-.5*g)[...,None];H-=g*6
    for y in(9,29):
        Y=int((y+5)*P);g=np.exp(-((np.arange(h)-Y)/2.6)**2)[:,None];c*=(1-.5*g)[...,None];H-=g*6
    # green court paint, mostly walked off
    pm=sm(fbm(h,w,1.25,25)+.35*mid+.3*fine,-.75,.35);c=mixc(c,hexc('#4d7f63')*(1+.05*mid+.05*fine)[...,None],pm*.8);H+=pm*1.1
    k=crack(h,w,28,4,60);c*=(1-.7*np.clip(gf(k,.7)*1.6,0,1))[...,None];H-=gf(k,1.1)*8
    y,x=np.mgrid[0:h,0:w].astype(np.float32);X,Y=x/P-5,y/P-5;wearn=sm(fine*.5+mid*.6+fbm(h,w,1.3,29)*.5,-1.1,.6)
    for cx in(-7,67):
        d=np.abs(np.hypot(X-cx,Y-22)-23);c=mixc(c,'#d9a92f',sm(-d,-.5,-.38)*(1-wearn)*.75)
    dl=lines('p',4,.0);m=sm(-dl,-.27,-.2)*np.clip(wearn+.25,0,1);c=mixc(c,'#f4f1e4',m*.92);H+=m*1.2
    d=sm(-edge()/4+.5*fbm(h,w,1.4,31)+.35,.1,1.3)*.6;c=mixc(c,'#c08d55',d);fin('school',c,H,.33,np.clip(.8-.16*pm+.05*mid,0,1))
def village():
    h,w=H_,W;big,mid,fine=fbm(h,w,1.8,41),fbm(h,w,1.25,42),fbm(h,w,.45,43,30)
    c=np.ones((h,w,3),np.float32)*hexc('#a5673a');c*=(1+.07*big+.05*mid+.06*fine)[...,None];c=mixc(c,'#c9935c',sm(big+.5*mid,.3,2)*.5);c=mixc(c,'#7c4322',sm(-big-.4*mid,.6,2.2)*.45)
    H=.55*fine+2.1*mid
    # swept with a palm broom
    y,x=np.mgrid[0:h,0:w].astype(np.float32);r=np.random.default_rng(44);sw=np.zeros((h,w),np.float32)
    for i in range(46):
        cx,cy,R=r.random()*w,r.random()*h+260,230+r.random()*170;d=np.hypot(x-cx,y-cy);a=np.arctan2(y-cy,x-cx);a0=-1.57+(r.random()-.5)*1.5;m=sm(-np.abs(a-a0),-.75,-.3)*sm(-np.abs(d-R),-70,-35);sw=sw*(1-m)+m*(np.sin(d*.55+3*np.sin(a*5))+.5*np.sin(d*.23))
    H+=sw*.9;c*=(1+.05*sw)[...,None]
    C,S,M=stones(h,w,1500,1.5,8,45,['#8e6a4c','#6b442a','#b98f64','#a39079'],False,4);c=c*(1-M[...,None])+C*M[...,None];H=np.maximum(H,H+S*.8)
    k=crack(h,w,46,5,40);c*=(1-.55*np.clip(gf(k,.8)*1.5,0,1))[...,None];H-=gf(k,1.3)*6
    dl=lines('a',5,.16)+.1*mid*.6+.05*fine;as_=sm(-dl,-.5,-.12)*sm(fine*.7+mid*.4,-1.8,.3);c=mixc(c,'#ebe1cd',as_*.92);c=mixc(c,'#d9c8ab',sm(-dl,-1.5,0)*.18);H+=as_*1.6
    fin('village',c,H,.3,np.clip(.93+.02*mid,0,1))
def indoor():
    h,w=H_,W;c=np.zeros((h,w,3),np.float32);H=np.zeros((h,w),np.float32);r=np.random.default_rng(61);bh=70
    gr=fbm(h,w,1.0,62);
    for j,y in enumerate(range(0,h,bh)):
        x=-int(r.random()*500)
        while x<w:
            l=int(330+r.random()*300);x0,x1=max(0,x),min(w,x+l)
            if x1>x0:
                y1=min(h,y+bh);hh,ww=y1-y,x1-x0;n=fbm(bh*2,max(64,l//6),1.3,int(r.integers(1e6)));g=cv2.resize(n,(l,bh*2),interpolation=cv2.INTER_CUBIC)[:hh,x0-x:x0-x+ww]
                Y=np.arange(hh)[:,None]+9*cv2.resize(fbm(64,64,1.8,int(r.integers(1e6))),(l,bh))[:hh,x0-x:x0-x+ww];ring=.5+.5*np.sin(Y*(.35+.35*r.random())+r.random()*6)
                b=hexc(['#a8673a','#b8773f','#96582f','#c0834a','#a5643a'][r.integers(5)])*(.93+.14*r.random());p=np.ones((hh,ww,3),np.float32)*b;p*=(1+.07*g)[...,None];p=mixc(p,'#6b3818',ring*.26*(1+.3*g))
                e=np.minimum(np.minimum(np.arange(hh)[:,None],hh-1-np.arange(hh)[:,None])*np.ones((1,ww)),np.minimum(np.arange(x0-x,x0-x+ww),l-1-np.arange(x0-x,x0-x+ww))[None]*np.ones((hh,1)));s=sm(e,0,2.4)
                c[y:y1,x0:x1]=p*(.35+.65*s)[...,None];H[y:y1,x0:x1]=(s-1)*3+.18*g
            x+=l
    sc=np.zeros((h,w),np.uint8)
    for i in range(420):
        x,y,a,l=r.random()*w,r.random()*h,r.random()*6.28,20+r.random()*150;cv2.line(sc,(int(x),int(y)),(int(x+np.cos(a)*l),int(y+np.sin(a)*l)),int(50+r.random()*110),1,cv2.LINE_AA)
    sc=sc.astype(np.float32)/255;dl=lines('t',6,0);m=sm(-dl,-.26,-.22);c=mixc(c,hexc('#f3eee0')*(1+.02*gr[...,None]),m*.95);H+=m*.7;c=mixc(c,'#e6c79c',sc*.28)
    mid=fbm(h,w,1.3,64);fin('indoor',c,H,.35,np.clip(.36+.07*mid+.3*sc+.12*m,0.1,1),.2)
def champ():
    h,w=H_,W;fine,mid,big=fbm(h,w,.15,81,90),fbm(h,w,1.2,82),fbm(h,w,1.8,83);r=np.random.default_rng(84)
    # terrazzo: green ground with marble and brass chips, polished
    c=np.ones((h,w,3),np.float32)*hexc('#1d5a41');c*=(1+.05*mid+.03*fine)[...,None];X=np.arange(w)/P-5
    band=((np.floor(X/5)%2)*sm(np.minimum(X%5,5-X%5),0,.04)).astype(np.float32);c*=(1+.17*band[None])[...,None]
    C,S,M=stones(h,w,5200,1.5,7,85,['#3f8a68','#0f3e2b','#7fb79a','#2c7354','#174a36','#c8d8c4'],False,2.4);c=c*(1-.7*M[...,None])+C*.7*M[...,None]
    dl=lines('i',7,0);m=sm(-dl,-.2,-.16);rim=sm(-dl,-.27,-.23)-m;c=mixc(c,'#0a2219',rim*.8);c=mixc(c,hexc('#e2b95a')*(1+.05*fine[...,None]),m);H=-rim*1.5
    met=np.round(m*255)/255;save('f-champ',c,90);save('n-champ',normal(H,.3),84);save('r-champ',np.dstack([mid*0+1,np.clip(.24+.05*mid+.06*m,0,1),met]),82)
def ground(n,seed,base,lo,hi,cols,nst,rmax,extra=None):
    s=1536;big,mid,fine=fbm(s,s,1.6,seed),fbm(s,s,1.1,seed+1),fbm(s,s,.4,seed+2,30);c=np.ones((s,s,3),np.float32)*hexc(base);c*=(1+.05*big+.05*mid+.07*fine)[...,None]
    c=mixc(c,lo,sm(-mid-.4*big,.5,2.2)*.5);c=mixc(c,hi,sm(mid+.4*big,.5,2.2)*.45);H=.7*fine+2.4*mid+3*big
    C,S,M=stones(s,s,nst,1.3,rmax,seed+3,cols,True,5);c=c*(1-M[...,None])+C*M[...,None];H=H+S*1.0;c*=ao(H,6,.1)[...,None]
    save('g-'+n,cv2.resize(c.astype(np.float32),(1280,1280),interpolation=cv2.INTER_AREA),76);save('gn-'+n,cv2.resize(normal(H,.32).astype(np.float32),(768,768),interpolation=cv2.INTER_AREA),78)
def tiles():
    s=1024;c=np.zeros((s,s,3),np.float32);H=np.zeros((s,s),np.float32);r=np.random.default_rng(5);t=256;mid,fine=fbm(s,s,1.4,6),fbm(s,s,.4,7,30)
    for i in range(4):
        for j in range(4):c[i*t:i*t+t,j*t:j*t+t]=hexc('#8b2f22' if (i+j)%2 else '#d9cfb8')*(.93+.12*r.random())
    e=np.minimum(np.arange(s)%t,t-1-np.arange(s)%t);g=sm(np.minimum(e[None],e[:,None]).astype(float),2,5);c*=(1+.05*mid+.03*fine)[...,None];c=mixc(c,'#4a4038',1-g);H=(g-1)*3;save('g-indoor',c);save('gn-indoor',normal(H,.4))
def table():
    s=1024;n=cv2.resize(fbm(s,128,1.2,9),(s,s),interpolation=cv2.INTER_CUBIC);Y=np.arange(s)[:,None]+30*cv2.resize(fbm(64,64,1.8,10),(s,s));ring=.5+.5*np.sin(Y*.16);c=np.ones((s,s,3),np.float32)*hexc('#4a2814');c*=(1+.12*n)[...,None];c=mixc(c,'#1e0d05',ring*.5);save('g-champ',c);save('gn-champ',normal(n*.3,.3))

def font(n,z):return ImageFont.truetype('%s/%s.ttf'%(FONTS,n),z)
def word(w,h,items):
    m=Image.new('L',(w,h),0);d=ImageDraw.Draw(m)
    for t,f,z,x,y in items:d.text((x,y),t,255,font=font(f,z))
    return np.asarray(m,np.float32)/255
def wall(n,seed,top,bot,split,items,ink,dirt,plaster='#a59a88'):
    """2048 x 640 covers 160 x 50 cm of wall, foot at the bottom row"""
    h,w=640,2048;big,mid,fine=fbm(h,w,1.7,seed),fbm(h,w,1.15,seed+1),fbm(h,w,.4,seed+2,40);y=np.arange(h)[:,None]*np.ones((1,w))
    c=np.ones((h,w,3),np.float32)*hexc(top);c=mixc(c,bot,sm(y+2*mid,split-2,split+2));c*=(1+.035*big+.03*mid+.03*fine)[...,None];H=.4*fine+.8*mid
    m=word(w,h,items);m=warp(m,1.5*mid,1.5*fbm(h,w,1.2,seed+5));c=mixc(c,ink,m*sm(fine*.4+mid*.5,-1.7,-.2)*.9)
    p=sm(fbm(h,w,1.35,seed+6)+.4*mid+(y/h-.85)*1.3,1.15,1.27);c=mixc(c,hexc(plaster)*(1+.06*fine[...,None]),p);H-=p*4
    st=cv2.resize(fbm(64,w,1.0,seed+7),(w,h));c*=(1-.16*sm(st,.2,2)*(1-y/h))[...,None]
    s=sm(y/h+.09*mid+.05*fbm(h,w,1.5,seed+8),.84,1.06);c=mixc(c,dirt,s*.85);k=crack(h,w,seed+9,5,40);c*=(1-.6*np.clip(gf(k,.8)*1.5,0,1))[...,None];H-=gf(k,1)*6
    save('w-'+n,c,84);save('wn-'+n,cv2.resize(normal(H,.35).astype(np.float32),(1024,320),interpolation=cv2.INTER_AREA),76)
def mud():
    h,w=640,2048;big,mid,fine=fbm(h,w,1.7,91),fbm(h,w,1.25,92),fbm(h,w,.5,93,30);y=np.arange(h)[:,None]*np.ones((1,w));c=np.ones((h,w,3),np.float32)*hexc('#9a5630');c*=(1+.07*big+.07*mid+.06*fine)[...,None]
    r=np.random.default_rng(94);s=np.zeros((h,w),np.float32)
    for i in range(5200):x,Y,a,l=r.random()*w,r.random()*h,r.random()*3.14,8+r.random()*34;cv2.line(s,(int(x),int(Y)),(int(x+np.cos(a)*l),int(Y+np.sin(a)*l)),float(.5+r.random()*.5),1,cv2.LINE_AA)
    c=mixc(c,'#d3a566',s*.6);H=.8*fine+4*mid+3*big+s*2;k=crack(h,w,95,22,40);c*=(1-.6*np.clip(gf(k,1)*1.5,0,1))[...,None];H-=gf(k,1.2)*9
    # painted uli-like bands: simple triangles and dots
    m=np.zeros((h,w),np.uint8)
    for i in range(0,w,90):cv2.fillPoly(m,[np.array([[i,510],[i+45,430],[i+90,510]])],255);cv2.circle(m,(i+45,545),9,255,-1)
    cv2.rectangle(m,(0,412),(w,420),255,-1);cv2.rectangle(m,(0,570),(w,578),255,-1);c=mixc(c,'#efe4cf',warp(m.astype(np.float32)/255,2*mid,2*mid)*sm(fine*.5+mid*.5,-1.3,.2)*.88);c=mixc(c,'#7a3d1e',sm(y/h+.08*mid,.75,1)*.6);save('w-village',c,84);save('wn-village',cv2.resize(normal(H,.3).astype(np.float32),(1024,320),interpolation=cv2.INTER_AREA),76)
def canopy():
    """light through a mango tree: bright = sun"""
    s=512;r=np.random.default_rng(7);im=Image.new('L',(s,s),255);d=ImageDraw.Draw(im)
    for i in range(520):
        x,y=r.random()*s,r.random()**1.7*s*.95
        if r.random()<.25+.5*(x/s-.5)**2*4*.5+ (y/s)*.4:continue
        a,l,b=r.random()*3.14,16+r.random()*22,4+r.random()*4;q=[(x+np.cos(a)*l*t-np.sin(a)*b*np.sin((t+1)*1.57)*k,y+np.sin(a)*l*t+np.cos(a)*b*np.sin((t+1)*1.57)*k) for k,ts in((1,np.linspace(-1,1,9)),(-1,np.linspace(1,-1,9))) for t in ts];d.polygon(q,fill=0)
    a=np.asarray(im,np.float32)/255;a=.55+.45*gf(a,3);save('canopy',np.dstack([a]*3),88)
def cork():
    s=512;m,f=fbm(s,s,1.3,3),fbm(s,s,.5,4,20);c=np.ones((s,s,3),np.float32)*hexc('#b8895a');C,S,M=stones(s,s,700,2,9,5,['#8b5d36','#d2a878','#6f4526','#c69a69']);c=c*(1-.7*M[...,None])+C*.7*M[...,None];c*=(1+.05*m+.05*f)[...,None];save('liner',c)
    h=512;c=np.ones((h,h,3),np.float32)*hexc('#b48a5c');g=np.sin(np.arange(h)*.8)[None]*.03;c*=(1+g+.03*f+.05*m)[...,None];save('card',c)
jobs=dict(street=(street,()),school=(school,()),village=(village,()),indoor=(indoor,()),champ=(champ,()),mud=(mud,()),canopy=(canopy,()),cork=(cork,()),tiles=(tiles,()),table=(table,()),
 g1=(ground,('street',101,'#9a5735','#6b3820','#b97a50',['#7c4a30','#a5694a','#8d7f70','#653825','#b08a6c'],1500,15)),
 g2=(ground,('school',111,'#c1925f','#8b5f37','#dcb786',['#9c7650','#d8bd92','#8b8272','#6e5439'],1900,17)),
 g3=(ground,('village',121,'#8f4f28','#5b2c12','#b5753f',['#6b3a1c','#a06a3e','#84705a','#563018'],1700,17)),
 w1=(wall,('street',131,'#d8c9a0','#4b8791',440,[('POST NO BILL','stencil',112,520,488),('THIS HOUSE IS NOT FOR SALE','marker',50,1330,525)],'#a3201c','#9b5230')),
 w2=(wall,('school',141,'#efe2b4','#2f7a4d',585,[('SILENCE IS GOLDEN','passion',105,470,480),('BLOCK C','passion',112,1290,475),('JSS 2A','marker',70,1700,505)],'#1b3f7a','#b98652')),
 w3=(wall,('indoor',151,'#e9e3d0','#2b6e57',590,[('VIEWING CENTRE','passion',112,480,470),('NO CREDIT TODAY','marker',72,1240,500)],'#0d5b3a','#6b5a48')),
 w4=(wall,('champ',161,'#14402d','#0d2c1f',420,[],'#e2b95a','#0a1f16','#14402d')))
if __name__=='__main__':
    ks=sys.argv[1:] or list(jobs)
    with ProcessPoolExecutor(4) as ex:
        for k,f in [(k,ex.submit(jobs[k][0],*jobs[k][1])) for k in ks]:f.result()
