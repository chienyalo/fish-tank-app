const button=document.querySelector('#installApp'),hint=document.querySelector('#installHint');let installPrompt=null,problem='';
const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function message(text){hint.hidden=false;hint.textContent=text;}
function ready(){if(installed()){button.hidden=true;return;}button.hidden=false;button.textContent=ios?'加入主畫面':installPrompt?'安裝魚缸':'安裝魚缸說明';}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;problem='';ready();});
window.addEventListener('appinstalled',()=>{button.hidden=true;hint.hidden=true;installPrompt=null;});
button.onclick=async()=>{if(installPrompt){const current=installPrompt;await current.prompt();const choice=await current.userChoice;installPrompt=null;ready();message(choice.outcome==='accepted'?'已送出安裝要求，請查看手機主畫面。':'已取消安裝，可稍後從瀏覽器選單再試。');return;}if(ios){message('請在 Safari 開啟魚缸，點選「分享」→「加入主畫面」。');return;}message(problem||'請用一般模式的 Chrome 開啟，登入並重新整理後，查看「⋮」→「加入主畫面」。若仍只有「建立捷徑」，代表瀏覽器尚未允許安裝。');};
async function prepare(){ready();if(!('serviceWorker'in navigator)){problem='此瀏覽器未提供離線功能，請使用一般模式的 Chrome 開啟。';return;}try{
 // Authenticated Sites require cookies for both the manifest and worker assets.
 const response=await fetch('./manifest.webmanifest',{credentials:'include',cache:'no-store'});const type=response.headers.get('content-type')||'';if(!response.ok||response.redirected||type.includes('text/html'))throw Error('manifest-unavailable');const manifest=await response.json();if(manifest.display!=='standalone'||!manifest.icons?.length)throw Error('manifest-invalid');
 await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
}catch(error){problem=error.message?.startsWith('manifest')?'瀏覽器無法讀取安裝資訊，請確認已登入魚缸網站後重新整理。':'離線功能未能啟動；若使用無痕模式，請改用一般分頁再試。';}}
if(document.readyState==='complete')prepare();else window.addEventListener('load',prepare,{once:true});
