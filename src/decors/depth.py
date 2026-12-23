import cv2,numpy as np,onnxruntime as ort
A='/home/claude/yohann-ghellis-portfolio/assets/rooms/'
s=ort.InferenceSession('da.onnx'); inp=s.get_inputs()[0].name
def run(rgb):
    x=cv2.resize(rgb,(1246,700),interpolation=cv2.INTER_AREA).astype('f4')/255; x=(x-[.485,.456,.406])/[.229,.224,.225]
    d=s.run(None,{inp:x.transpose(2,0,1)[None].astype('f4')})[0][0]; d=(d-d.min())/(d.max()-d.min()); return cv2.resize(d,(1600,900),interpolation=cv2.INTER_CUBIC)
def rd(f): return cv2.imread(A+f,cv2.IMREAD_UNCHANGED)
L={'plateau':['plateau-mid','plateau-near'],'couloir':['couloir-mid','couloir-near'],'mer':[],'vitrine':['vitrine-mid2','vitrine-tv'],'formation':['formation-mid','formation-near'],'accueil':['accueil-mid','accueil-near']}
rows=[]
for r,ls in L.items():
    sc=rd(r+'-scene-3200.webp')[...,:3]; d=run(sc[...,::-1]); np.save(r+'-scene.npy',d.astype('f2'))
    c=cv2.resize(sc,(2560,1440),interpolation=cv2.INTER_AREA)
    for l in ls:
        m=rd(l+'-2560.webp'); a=m[...,3:]/255.; c=(c*(1-a)+m[...,:3]*a).astype('u1')
    dc=run(c[...,::-1]); np.save(r+'-comp.npy',dc.astype('f2'))
    rows.append(np.hstack([cv2.resize(c,(480,270)),cv2.cvtColor((cv2.resize(d,(480,270)).clip(0,1)*255).astype('u1'),cv2.COLOR_GRAY2BGR),cv2.cvtColor((cv2.resize(dc,(480,270)).clip(0,1)*255).astype('u1'),cv2.COLOR_GRAY2BGR)])); print(r,flush=True)
cv2.imwrite('/tmp/dep.jpg',np.vstack([np.hstack(rows[i:i+2]) for i in (0,2,4)]))
