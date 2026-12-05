import os, io, json, zipfile, shutil

ROOT = '/tmp/genesis'
OUT = '/tmp/operit_genesis_1.0.2.toolpkg'

# 排除项：校验/构建脚本、日志、md 冗余源
EXCLUDE_DIRS = {'.git', '__pycache__'}
EXCLUDE_FILES = {
    'verify.js',
    'patch_hooks.py', 'make_service.py', 'fix_service2.py', 'fix_service3.py',
    'make_tools.py', 'fix_all.py', 'fix_detect.py', 'fix_verify.py',
    'fix_cards.py', 'rename_pkg.py', 'pack.py', 'test_persist.js',
}
EXCLUDE_EXT = {'.py', '.log'}

def keep(name):
    return name not in EXCLUDE_FILES and not name.endswith(tuple(EXCLUDE_EXT))

if os.path.exists(OUT):
    os.remove(OUT)

count = 0
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as z:
    for base, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]
        for f in files:
            if not keep(f):
                continue
            full = os.path.join(base, f)
            rel = os.path.relpath(full, ROOT).replace(os.sep, '/')
            z.write(full, rel)
            count += 1

print('packed files:', count)
print('size:', os.path.getsize(OUT))

# 校验包内结构
with zipfile.ZipFile(OUT) as z:
    names = z.namelist()
    print('has manifest:', 'manifest.json' in names)
    print('has main:', 'dist/main.js' in names)
    print('has ui:', 'dist/ui/dashboard/index.ui.js' in names)
    print('has tools:', 'dist/packages/genesis_tools.js' in names)
    print('shared count:', len([n for n in names if n.startswith('dist/shared/')]))
    bad = z.testzip()
    print('zip ok:', bad is None)