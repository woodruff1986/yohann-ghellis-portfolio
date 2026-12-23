from PIL import Image
import glob,os,re
A='/home/claude/yohann-ghellis-portfolio/assets/'; os.makedirs(A+'rendu',exist_ok=True); t0=t1=0
for f in sorted(glob.glob(A+'rooms/*.avif')):
    n=os.path.basename(f)[:-5]; m=re.match(r'(.*)-(\d+)$',n); src=None
    for c in ([f'out/{m.group(1)}-{w}.png' for w in (3200,2560)] if m else [])+[f'out/{n}.png']:
        if os.path.exists(c): src=c; break
    if not src: print('pas de source',n); continue
    im=Image.open(src); sz=Image.open(f).size
    if im.size!=sz: im=im.resize(sz,Image.LANCZOS)
    im.save(A+'rendu/'+n+'.avif','AVIF',quality=54,speed=6); t0+=os.path.getsize(f); t1+=os.path.getsize(A+'rendu/'+n+'.avif')
for r in ('vitrine','plateau'): Image.open(f'out/{r}-scene-3200.png').resize((512,288),Image.LANCZOS).save(A+f'rendu/env-{r}.webp',quality=72,method=6)
print('total',t0//1024,'->',t1//1024,'Ko')
