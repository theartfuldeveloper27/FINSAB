import {initializeApp} from 'firebase/app';
import {getAuth,signInWithCredential,GoogleAuthProvider,OAuthProvider,PhoneAuthProvider,RecaptchaVerifier,signOut,onAuthStateChanged} from 'firebase/auth';
import {initializeFirestore,persistentLocalCache,doc,collection,onSnapshot,writeBatch,waitForPendingWrites} from 'firebase/firestore';
import {FirebaseAuthentication as FA} from '@capacitor-firebase/authentication';
import {Capacitor} from '@capacitor/core';
import {Filesystem,Directory,Encoding} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';
import {App} from '@capacitor/app';
import {StatusBar,Style} from '@capacitor/status-bar';
import {Haptics,ImpactStyle} from '@capacitor/haptics';
import cfg from './firebase-config.js';

const app=initializeApp(cfg),auth=getAuth(app);
// offline cache: entries are saved on the phone and synced automatically when internet returns
const db=initializeFirestore(app,{localCache:persistentLocalCache()});
let uid=null,unsub=[],last=new Map(),lm='',vid='',rv,pt,outing=false;
const cj=o=>JSON.stringify(o,(k,v)=>v&&typeof v=='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort()):v);
const mref=()=>doc(db,'users',uid,'meta','main'),tcol=()=>collection(db,'users',uid,'tx');
const local=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}render()};

let pend=0;const sy=()=>{const e=document.getElementById('sy');if(e)e.className='sy '+(navigator.onLine?(pend?'sync':''):'off')};addEventListener('online',sy);addEventListener('offline',sy);
function flush(){if(!uid)return;const ops=[],ids=new Set();
 S.tx.forEach(t=>{ids.add(t.id);const d=JSON.parse(JSON.stringify(t)),j=cj(d);if(last.get(t.id)!==j){last.set(t.id,j);ops.push(b=>b.set(doc(tcol(),t.id),d))}});
 [...last.keys()].forEach(id=>{if(!ids.has(id)){last.delete(id);ops.push(b=>b.delete(doc(tcol(),id)))}});
 const m=JSON.parse(JSON.stringify({pf:S.pf||null,acc:S.acc,bud:S.bud,tb:S.tb||0,cats:S.cats})),mj=cj(m);
 if(mj!==lm&&(S.pf||lm)){lm=mj;ops.push(b=>b.set(mref(),m))}
 for(let i=0;i<ops.length;i+=400){const b=writeBatch(db);ops.slice(i,i+400).forEach(f=>f(b));b.commit().catch(()=>{})}if(ops.length){pend++;sy();waitForPendingWrites(db).then(()=>{pend--;sy()}).catch(()=>{pend--;sy()})}}

const Cloud={
 async google(){const r=await FA.signInWithGoogle();await signInWithCredential(auth,GoogleAuthProvider.credential(r.credential?.idToken,r.credential?.accessToken));return{m:'Google'}},
 async apple(){const r=await FA.signInWithApple();await signInWithCredential(auth,new OAuthProvider('apple.com').credential({idToken:r.credential?.idToken,rawNonce:r.credential?.nonce}));return{m:'Apple'}},
 async sendCode(num){return new Promise(async(ok,no)=>{const h=await FA.addListener('phoneCodeSent',e=>{vid=e.verificationId;h.remove();ok()});try{const o={phoneNumber:num};if(!Capacitor.isNativePlatform()){rv=rv||new RecaptchaVerifier(auth,'rc',{size:'invisible'});o.recaptchaVerifier=rv}await FA.signInWithPhoneNumber(o)}catch(e){h.remove();no(e)}})},
 async verify(code,ph){await signInWithCredential(auth,PhoneAuthProvider.credential(vid,code));return{m:'Phone',ph}},
 // starts live sync; resolves after first data arrives (or 4s, e.g. slow network)
 start(){if(!auth.currentUser)return Promise.resolve();if(uid===auth.currentUser.uid&&unsub.length)return Promise.resolve();uid=auth.currentUser.uid;
  return new Promise(res=>{let n=0;const done=()=>{if(++n==2){flush();res()}};setTimeout(res,4000);
   unsub=[onSnapshot(mref(),s=>{if(s.exists()&&!s.metadata.hasPendingWrites){const d=s.data();if(d.pf)S.pf=d.pf;['acc','bud','tb','cats'].forEach(k=>d[k]!=null&&(S[k]=d[k]));lm=cj(d);local()}done()}),
   onSnapshot(tcol(),s=>{s.docChanges().forEach(c=>{if(c.doc.metadata.hasPendingWrites)return;const d=c.doc.data();
    if(c.type=='removed'){S.tx=S.tx.filter(x=>x.id!=c.doc.id);last.delete(c.doc.id)}else{last.set(c.doc.id,cj(d));const i=S.tx.findIndex(x=>x.id==d.id);i<0?S.tx.push(d):S.tx[i]=d}});local();done()})]})},
 push(){clearTimeout(pt);pt=setTimeout(flush,400)},
 async out(){outing=true;try{await Promise.race([waitForPendingWrites(db),new Promise(r=>setTimeout(r,3000))])}catch(e){}unsub.forEach(f=>f());unsub=[];uid=null;try{await FA.signOut()}catch(e){}await signOut(auth)},
 async exp(c){if(Capacitor.isNativePlatform()){const r=await Filesystem.writeFile({path:'finsab.csv',data:c,directory:Directory.Cache,encoding:Encoding.UTF8});await Share.share({title:'FinSab export',url:r.uri})}
  else{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([c],{type:'text/csv'}));a.download='finsab.csv';a.click()}}
};
window.Cloud=Cloud;
onAuthStateChanged(auth,u=>{if(u&&S.user)Cloud.start();else if(!u&&S.user&&!outing){S.user=null;local();OB=null;ob()}});

sy();
const nat=Capacitor.isNativePlatform();
Cloud.hap=()=>{nat&&Haptics.impact({style:ImpactStyle.Light}).catch(()=>{})};
if(nat){
 StatusBar.setStyle({style:Style.Dark}).catch(()=>{});
 StatusBar.setBackgroundColor({color:'#5856d6'}).catch(()=>{});
 // Android back button: close sheet / go back a step / go to first tab, exit only from the home tab
 App.addListener('backButton',()=>{const o=document.getElementById('ob');
  if(o&&o.style.display=='block'){if(OB&&(OB.s==2||OB.s==3)){OB.s--;ob()}else if(OB&&OB.s==1&&!S.pf){OB.s=0;ob()}else if(OB&&OB.s==4&&S.pf&&S.user)obx();else App.exitApp();return}
  if(F){cl();return}if(tab!='tx'){go('tx');return}App.exitApp()});
}else if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
