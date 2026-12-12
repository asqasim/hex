/* Application state. Settings, profile and offline results persist in localStorage. */
let S={vol:.5,sfx:true,hap:true,last:true,cr:true,name:'Player',country:'Pakistan',bio:'',av:'a'+Math.floor(Math.random()*232),joined:Date.now(),signed:false,...LS.get('s',{})}; // settings + profile
let ST=LS.get('st',[]);   // finished offline games
let G;                    // current game
let R;                    // current multiplayer room
let mode='ai';            // 'ai' | 'local': which game is being set up
let reply=null;           // chat message being replied to
const sv=()=>LS.set('s',S);
if(!/^a\d{1,3}$/.test(S.av)||+S.av.slice(1)>=232){S.av='a'+Math.floor(Math.random()*232);sv()}
