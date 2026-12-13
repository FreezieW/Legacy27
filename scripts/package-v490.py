"""Package the exact Git checkout. No local configs, credentials or runtime data."""
import os, json, hashlib, subprocess, zipfile, pathlib, sys
root=pathlib.Path('.')
sha=subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()
meta=json.loads((root/'hosting/release.json').read_text())
channel='candidate'
if os.environ.get('GITHUB_REF','')=='refs/tags/v'+meta['version']:
    channel='release'
out=pathlib.Path('v490-package');out.mkdir(exist_ok=True)
archive=out/'source.zip'
subprocess.run(['git','archive','--format=zip','-o',str(archive),sha],check=True)
target=out/'legacy27-windows.zip'
with zipfile.ZipFile(archive) as source,zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as result:
    for info in source.infolist():
        name=info.filename
        if name.startswith('.github/') or name=='.github/' or name.startswith('.git'):continue
        if name=='build-info.json':continue
        if name.startswith('node_modules/') or name=='config.json' or name.startswith('.env') or name.endswith(('.dump','.dump.json')):raise RuntimeError('Unexpected sensitive tracked path: '+name)
        result.writestr(info,source.read(info))
    result.writestr('build-info.json',json.dumps({'format':1,'version':meta['version'],'engine':meta['engine'],'commit':sha,'channel':channel},indent=2))
archive.unlink()
digest=hashlib.sha256(target.read_bytes()).hexdigest()
(out/'legacy27-windows.zip.sha256').write_text(digest+'  legacy27-windows.zip\n')
print('V49.0 package',sha,channel,target.stat().st_size,digest)
