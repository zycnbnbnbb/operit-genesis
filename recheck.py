import os, zipfile, shutil, subprocess, io

SRC = '/tmp/operit_genesis_1.0.0.toolpkg'
DST = '/tmp/genesis_check'
if os.path.exists(DST):
    shutil.rmtree(DST)
os.makedirs(DST)

with zipfile.ZipFile(SRC) as z:
    z.extractall(DST)

# 拷贝 verify.js 进解包目录再跑
shutil.copy('/tmp/genesis/verify.js', DST + '/verify.js')
v = io.open(DST + '/verify.js', encoding='utf-8').read()
v = v.replace('const ROOT_DIR = "/tmp/genesis";', 'const ROOT_DIR = "/tmp/genesis_check";')
io.open(DST + '/verify.js', 'w', encoding='utf-8').write(v)

r = subprocess.run(['node', 'verify.js'], cwd=DST, capture_output=True, text=True)
out = r.stdout.strip().splitlines()
print('\n'.join(out[-8:]))
print('EXIT:', r.returncode)
if r.returncode != 0:
    print((r.stderr or '')[-1500:])