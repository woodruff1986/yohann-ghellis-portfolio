import cv2,numpy as np,sys,os
A='/home/claude/yohann-ghellis-portfolio/assets/rooms/'; OUT='out/'; os.makedirs(OUT,exist_ok=True)
rd=lambda f:cv2.cvtColor(cv2.imread(A+f,-1),cv2.COLOR_BGRA2RGBA if cv2.imread(A+f,-1).shape[2]==4 else cv2.COLOR_BGR2RGB)
G=lambda x,s,sy=None:cv2.GaussianBlur(x,(0,0),s,sigmaY=sy or s,borderType=cv2.BORDER_REPLICATE)
up=lambda f,w,h:cv2.resize(f,(w,h),interpolation=cv2.INTER_LINEAR)
W,H=1600,900
def tone(x):                                   # même formule que dans le shader des apparitions (site.js)
    x=np.clip(x,0,1); y=x+(x*x*(3-2*x)-x)*.34; l=(y*np.float32([.2126,.7152,.0722])).sum(-1,keepdims=True)
    y=l+(y-l)*1.02; k=(1-l)*(1-l)*l; return np.clip(y+k*np.float32([-.05,.0,.045])+l*l*(1-l)*np.float32([.03,.012,-.012]),0,1)
def ao(d):                                      # occlusion ambiante : paires d'échantillons opposés (nulle sur un plan), avec limite de portée
    d=G(d,1.2); o=np.zeros_like(d); n=0; w=1/(d+.16); sh=lambda x,y:cv2.warpAffine(d,np.float32([[1,0,x],[0,1,y]]),(W,H),borderMode=cv2.BORDER_REPLICATE)
    for r,k in ((4,.04),(9,.07),(18,.11),(32,.16)):
        for t in range(6):
            a=np.pi*(t+r*.37)/6; x,y=r*np.cos(a),r*np.sin(a); p=(sh(x,y)-d)*w; q=(sh(-x,-y)-d)*w; m=(p+q)/2
            o+=np.clip(m/k,0,1)*np.exp(-(np.maximum(np.abs(p),np.abs(q))/.13)**4); n+=1
    return 1-np.clip(G(o/n,1.8)*.95,0,.3)
def nrm(d):
    d=G(d,2.2); z=1/(d+.3); yy,xx=np.mgrid[0:H,0:W].astype('f4'); X=(xx-W/2)/W*1.5*z; Y=-(yy-H*.45)/W*1.5*z
    P=np.dstack([X,Y,z]); a=cv2.Sobel(P,cv2.CV_32F,1,0,ksize=5); b=cv2.Sobel(P,cv2.CV_32F,0,1,ksize=5); n=np.cross(b,a); n/=np.linalg.norm(n,axis=2,keepdims=True)+1e-6; n*=-np.sign((n*P).sum(-1,keepdims=True)+1e-9); return n
def relight(n): return 1+G(.15*(np.clip(n[...,1],-1,1)*.75-.12+.16*-n[...,2]*.5),3)   # plafond lumineux : ce qui regarde vers le haut reçoit plus
R={'plateau':(['plateau-mid'],['plateau-near']),'couloir':(['couloir-mid'],['couloir-near']),'mer':([],[]),'vitrine':(['vitrine-mid2','vitrine-tv'],['vitrine-near']),'formation':(['formation-mid'],['formation-near']),'accueil':(['accueil-mid'],['accueil-near'])}
HZ={'plateau':.13,'couloir':.16,'mer':.24,'vitrine':.10,'formation':.12,'accueil':.09}
def save(n,im): cv2.imwrite(OUT+n+'.png',cv2.cvtColor((im*255+.5).astype('u1'),cv2.COLOR_RGBA2BGRA if im.shape[2]==4 else cv2.COLOR_RGB2BGR),[cv2.IMWRITE_PNG_COMPRESSION,1])
rng=np.random.default_rng(3)
for r in (sys.argv[1:] or R):
    mids,nears=R[r]; sc=rd(r+'-scene-3200.webp')[...,:3].astype('f4')/255; w,h=3200,1800
    d=np.load(r+'-scene.npy').astype('f4'); dc=np.load(r+'-comp.npy').astype('f4'); s4=cv2.resize(sc,(W,H),interpolation=cv2.INTER_AREA)
    L=s4.max(2); n=nrm(d); lampe=G(np.clip((cv2.dilate(L,np.ones((5,5)))-.84)/.1,0,1)*(np.mgrid[0:H,0:W][0]<H*.42).astype('f4'),2)
    mul=ao(d)*relight(n); mul=1+(mul-1)*(1-lampe)
    dist=np.clip((1/(d+.22)-1/1.22)/(1/.22-1/1.22),0,1)**1.2; hz=HZ[r]*G(dist,3)*(1-lampe)
    hc=(np.median(s4[L>.8],0)*.93) if (L>.8).any() else np.float32([.9,.92,.88]); 
    if r=='accueil': hc=hc*np.float32([.62,.74,.9])
    e=np.clip((s4-.84)/.16,0,1)**2*np.clip((L-.86)/.1,0,1)[...,None]; q=cv2.resize(e,(400,225),interpolation=cv2.INTER_AREA)
    bl=sum(k*G(q,s) for s,k in ((3,.4),(9,.34),(26,.26))); bl=up(bl,W,H)*np.float32([1,.985,.93])*(1-L[...,None])**.7
    BK=.3
    def F(c,box=None):                            # applique les champs de la scène à une image (entière ou morceau)
        hh,ww=c.shape[:2]; f=np.dstack([mul,hz,bl])
        if box is not None: x0,y0,x1,y1=box; M=np.float32([[(x1-x0)*W/ww,0,x0*W],[0,(y1-y0)*H/hh,y0*H]]); f=cv2.warpAffine(f,M,(ww,hh),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE)
        else: f=up(f,ww,hh)
        c=c*f[...,:1]; c=c*(1-f[...,1:2])+hc*f[...,1:2]; b=f[...,2:]*BK; c=1-(1-c)*(1-b); return tone(c)
    o=F(sc); o=np.clip(o+(rng.standard_normal(o.shape[:2])*.0035)[...,None].astype('f4'),0,1); save(r+'-scene-3200',o)
    if r=='mer':
        save('mer-on-3200',F(rd('mer-on-3200.webp')[...,:3].astype('f4')/255))
        m=rd('mer-lampe.webp').astype('f4')/255; hh=.1328*W/H*m.shape[0]/m.shape[1]; save('mer-lampe',np.dstack([F(m[...,:3],(.4792,.4306,.4792+.1328,.4306+hh)),m[...,3]])); print(r,flush=True); continue
    # profondeur du composite ramenée à l'échelle de la scène (affine sur le fond visible)
    ms={l:rd(l+'-2560.webp').astype('f4')/255 for l in mids+nears if os.path.exists(A+l+'-2560.webp')}
    cov=np.zeros((H,W),'f4')
    for m in ms.values(): cov=np.maximum(cov,cv2.resize(m[...,3],(W,H),interpolation=cv2.INTER_AREA))
    bg=G(cov,6)<.01; k,b=np.polyfit(dc[bg],d[bg],1); da=(dc*k+b).astype('f4')
    floor=G(((n[...,1]>.55)&(np.mgrid[0:H,0:W][0]>H*.5)).astype('f4'),2)
    for l in mids:
        m=ms[l]; c,a=m[...,:3],m[...,3:]; M=cv2.resize(a[...,0],(W,H),interpolation=cv2.INTER_AREA)
        dd=np.abs(da-d)/(d+.15); t=M*np.exp(-(dd/.10)**2)*floor; wd=M*np.exp(-(dd/.32)**2)*floor; yy=np.mgrid[0:H,0:W][0]
        sh=np.clip(.75*np.clip(G(t,10,3.5)*4,0,1)+.5*np.clip(G(wd,40,13)*3,0,1),0,.78)*floor*.92
        if l=='vitrine-mid2': sh*=0
        am=ao(da)*relight(nrm(da)); am=1+(up(am,m.shape[1],m.shape[0])-1)*.8; c=tone(c*am[...,None]); sh=up(sh,m.shape[1],m.shape[0])[...,None]
        a2=a+(1-a)*sh; col=np.where(a2>1e-4,(c*a+np.float32([.03,.045,.03])*(1-a)*sh)/np.maximum(a2,1e-4),c); save(l+'-2560',np.dstack([col,a2]))
        if l=='plateau-mid':
            f=up(am,3840,2160)
            for nme,(x0,y0,x1,y1) in {'plateau-table':(2180,1460,2880,2020),'plateau-tasse':(2616,1506,2806,1685)}.items():
                p=rd(nme+'.webp').astype('f4')/255; fz=f
                if nme=='plateau-table': hm=np.zeros(f.shape,'u1'); hm[1440:1760,2560:2880]=1; q8=cv2.resize((f*127).clip(0,255).astype('u1'),(960,540)); hq=cv2.resize(hm,(960,540),interpolation=cv2.INTER_NEAREST); hq&=(cv2.resize(M,(960,540))>.5).astype('u1'); fz=np.where(cv2.GaussianBlur(hm.astype('f4'),(0,0),6)>.5,up(G(cv2.inpaint(q8,hq,3,cv2.INPAINT_TELEA).astype('f4')/127,3),3840,2160),f)
                g=cv2.resize(fz[y0:y1,x0:x1],p.shape[1::-1]); save(nme,np.dstack([tone(p[...,:3]*g[...,None]),p[...,3]]))
        if l==mids[0]: cv2.imwrite(f'/tmp/sh_{r}.jpg',(sh[::4,::4,0]*255).astype('u1'))
    for l in nears: m=ms[l]; save(l+'-2560',np.dstack([tone(m[...,:3]),m[...,3]]))
    print(r,'affine',round(float(k),2),round(float(b),2),flush=True)
