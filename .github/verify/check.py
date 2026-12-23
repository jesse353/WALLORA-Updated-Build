import subprocess,zipfile,io,glob,re,os,hashlib
from PIL import Image, ImageChops
bt=sorted(glob.glob(os.environ['ANDROID_HOME']+'/build-tools/*'))[-1]
apk='apk/app-debug.apk'
def run(*a): return subprocess.run(a,capture_output=True,text=True,check=True).stdout
def note(s): print('::notice::'+s.replace('\n','%0A'))
badg=run(bt+'/aapt','dump','badging',apk)
note('\n'.join(l for l in badg.splitlines() if l.startswith(('package:','application'))))
x=run(bt+'/aapt','dump','xmltree',apk,'AndroidManifest.xml')
note('manifest: '+' | '.join(l.strip() for l in x.splitlines() if re.search(r'android:(icon|roundIcon)',l)))
res=run(bt+'/aapt2','dump','resources',apk)
z=zipfile.ZipFile(apk)
cur=None; entries={}
for l in res.splitlines():
    m=re.match(r'\s*resource (0x\w+) (\S+)',l)
    if m: cur=m.group(2); entries[cur]={'id':m.group(1),'lines':[]}; continue
    if cur: entries[cur]['lines'].append(l.strip())
for k,v in entries.items():
    if 'ic_launcher' in k or 'wallora_icon' in k: note(k+' '+v['id']+' :: '+' ; '.join(v['lines']))
ok=bad=0
for k,v in entries.items():
    if not k.startswith('mipmap/ic_launcher'): continue
    name=k.split('/')[1]
    for l in v['lines']:
        m=re.match(r'\((\w*dpi)\) \(file\) (\S+\.png)',l)
        if not m: continue
        a=Image.open(io.BytesIO(z.read(m.group(2)))).convert('RGBA')
        b=Image.open(f'android/app/src/main/res/mipmap-{m.group(1)}/{name}.png').convert('RGBA')
        blank=Image.new('RGBA',a.size)
        pa=Image.alpha_composite(blank,a); pb=Image.alpha_composite(blank,b)
        same=a.size==b.size and all(e[1]==0 for e in ImageChops.difference(pa,pb).getextrema())
        ok+=same; bad+=not same
note(f'packaged PNGs pixel-identical to generated files: {ok}, different: {bad}')
ad=[n for n in z.namelist() if n.endswith('.xml') and 'ic_launcher' in n]
for n in ad: note(n+'\n'+run(bt+'/aapt','dump','xmltree',apk,n))
note('jpg/old vector left: '+str([n for n in z.namelist() if re.search(r'ic_launcher.*jpg|ic_wallora_launcher',n)]+[k for k in entries if 'ic_wallora_launcher' in k]))
note(run(bt+'/apksigner','verify','--print-certs',apk))
note('apk sha256 '+hashlib.sha256(open(apk,'rb').read()).hexdigest())
