import importlib.machinery
import importlib.util
import io
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

path=Path(__file__).resolve().parents[1]/'vps'/'opt'/'cfcx'/'bin'/'cfcx-salidas'
loader=importlib.machinery.SourceFileLoader('salidas',str(path))
spec=importlib.util.spec_from_loader(loader.name,loader)
mod=importlib.util.module_from_spec(spec)
loader.exec_module(mod)

class Proc:
    def __init__(self,*a,**kw):
        self.stdout=io.BytesIO(b'out_time_us=1000000\n')
        self.returncode=None;self.killed=False;self.args=a[0]
    def poll(self):return self.returncode
    def send_signal(self,_):self.returncode=0
    def kill(self):self.killed=True;self.returncode=-9
    def wait(self,timeout=None):return self.returncode

class WorkerTests(unittest.TestCase):
    def setUp(self):
        self.procs=[];self.reports=[]
        def popen(*a,**kw):
            p=Proc(*a,**kw);self.procs.append(p);return p
        self.p1=patch.object(mod.subprocess,'Popen',popen)
        self.p2=patch.object(mod,'pedir_eo',lambda u,d=None,**kw:self.reports.append(d) or {'ok':True})
        self.p1.start();self.p2.start()
        self.addCleanup(self.p1.stop);self.addCleanup(self.p2.stop)
    def cfg(self,n,d='youtube'):
        return {'id':'rtmps-'+str(n)*32,'destino':d,'canalId':'CH0'+str(n),'sesion':str(n)*8+'-0000-0000-0000-'+'0'*12,
          'ruta':'cfcx/ch'+str(n),'url':'rtmps://a.rtmps.youtube.com:443/live2' if d=='youtube' else 'rtmps://live-api-s.facebook.com:443/rtmp','clave':'CLAVE_'+str(n),'activa':True,
          'venceEn':(datetime.now(timezone.utc)+timedelta(seconds=20)).isoformat()}
    def resp(self,items):
        return {'ok':True,'protocolo':2,'habilitado':True,'salidas':items}
    def test_aislamiento_y_sesion(self):
        a,b=self.cfg(1),self.cfg(2);salidas={}
        mod.reconciliar_eo(salidas,self.resp([a,b]))
        self.assertEqual(2,len(self.procs));self.assertEqual(2,len(salidas))
        self.assertIn('copy',self.procs[0].args)
        self.assertIn('rtmp://127.0.0.1:1935/cfcx/ch1',self.procs[0].args)
        self.assertNotIn('CLAVE_',str(self.reports))
        mod.reconciliar_eo(salidas,self.resp([{**a,'activa':False},b]))
        self.assertIsNotNone(self.procs[0].returncode);self.assertIsNone(self.procs[1].returncode)
        b2={**b,'sesion':'33333333-0000-0000-0000-000000000000'}
        mod.reconciliar_eo(salidas,self.resp([b2]))
        self.assertIsNotNone(self.procs[1].returncode);self.assertEqual(3,len(self.procs))
    def test_lease_y_gate(self):
        s={};a=self.cfg(1)
        mod.reconciliar_eo(s,self.resp([a]))
        salida=s[a['id']];salida.lease=mod.time.monotonic()-1
        salida.apagar_lease()
        self.assertTrue(self.procs[0].killed)
        salida.vigilar_lease();self.assertIsNone(salida.proc)
        self.assertEqual('AUTORIZACION_VENCIDA',self.reports[-1]['error'])
        self.assertEqual(len(self.procs),1)
        mod.reconciliar_eo(s,{'protocolo':2,'habilitado':False,'salidas':[]})
        self.assertEqual({},s)
        with self.assertRaises(mod.SinAutorizacion):mod.reconciliar_eo(s,{'ok':True,'salidas':[]})
    def test_entrada_maliciosa(self):
        a=self.cfg(1)
        for cambio in [{'canalId':'CH00'},{'url':'rtmps://otro.example/live2'},{'url':'rtmp://a.rtmps.youtube.com/live2'},{'ruta':'../otra'},{'clave':'clave con espacio'}]:
            self.assertFalse(mod.validar_config_eo({**a,**cambio}))
        self.assertTrue(mod.validar_config_eo(a))
        with self.assertRaises(ValueError):mod.reconciliar_eo({},self.resp([a,a]))
        self.assertEqual(0,len(self.procs))

if __name__=='__main__':unittest.main()
