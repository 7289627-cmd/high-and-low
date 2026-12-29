var hlClient=null,hlClientKey='';
// one Supabase client for the whole page: the queue and every room share it
function hlSharedClient(cfg){var k=cfg.url+'|'+cfg.key;if(!hlClient||hlClientKey!==k){hlClient=window.supabase.createClient(cfg.url,cfg.key);hlClientKey=k}return hlClient}
window.makeSupabaseRoom=function(cfg){
  function getClient(){return hlSharedClient(cfg)}
  var myKey=Math.random().toString(36).slice(2,10)+Math.random().toString(36).slice(2,6);
  return {
    join:function(name){
      var ch=null;
      var myPres={},peers=new Map(),peerFns=[],connFns=[];
      var connected=false,subscribed=false,left=false;
      var sendTimer=null,lastSend=0,hbTimer=null,sweepTimer=null,notifyQueued=false,heardAt=0,askedAt=0;
      function rawSend(event,payload){
        if(left)return;
        try{var r=ch.send({type:'broadcast',event:event,payload:payload});if(r&&r.catch)r.catch(function(){})}catch(e){}
      }
      function sendNow(){
        if(sendTimer){clearTimeout(sendTimer);sendTimer=null}
        lastSend=Date.now();
        rawSend('p',{k:myKey,p:myPres});
      }
      function sendSoon(){
        if(sendTimer)return;
        var wait=Math.max(0,150-(Date.now()-lastSend));
        sendTimer=setTimeout(function(){sendTimer=null;sendNow()},wait);
      }
      function snapshot(){
        var list=[];
        peers.forEach(function(v,k){list.push({peer:k,presence:v.presence,updatedAt:v.updatedAt,heard:v.lastHeard,isMe:false,sameTab:false})});
        list.push({peer:myKey,presence:myPres,updatedAt:Date.now(),isMe:true,sameTab:true});
        return {peers:list};
      }
      function notifyPeers(){
        if(notifyQueued)return;notifyQueued=true;
        queueMicrotask(function(){
          notifyQueued=false;
          peerFns.slice().forEach(function(f){try{f(snapshot())}catch(e){}});
        });
      }
      function notifyConn(){connFns.slice().forEach(function(f){try{f(connected)}catch(e){}})}
      function startTimers(){
        if(!hbTimer)hbTimer=setInterval(function(){if(subscribed)sendNow()},3000);
        if(!sweepTimer)sweepTimer=setInterval(function(){
          var now=Date.now(),dropped=false;
          Array.from(peers.keys()).forEach(function(k){if(now-peers.get(k).lastHeard>10000){peers.delete(k);dropped=true}});
          if(dropped)notifyPeers();
        },2000);
      }
      function setup(){
        ch=getClient().channel('hl-'+name,{config:{broadcast:{self:false}}});
        ch.on('broadcast',{event:'p'},function(m){
          var pl=m&&m.payload;if(!pl||pl.k===myKey)return;
          var cur=peers.get(pl.k),now=heardAt=Date.now();
          if(typeof pl.k!=='string'||pl.k.length>40||(!cur&&peers.size>=40))return; // a room never holds that many phones
          var p=pl.p||{};
          if(!cur)peers.set(pl.k,{presence:p,updatedAt:now,lastHeard:now});
          else{
            if(JSON.stringify(cur.presence)!==JSON.stringify(p)){cur.presence=p;cur.updatedAt=now}
            cur.lastHeard=now;
          }
          notifyPeers();
        });
        ch.on('broadcast',{event:'hello'},function(m){
          var pl=m&&m.payload;if(!pl||pl.k===myKey)return;
          sendNow();
        });
        ch.on('broadcast',{event:'bye'},function(m){
          var pl=m&&m.payload;if(!pl||pl.k===myKey)return;
          var pv=peers.get(pl.k);
          if(pv){pv.presence=Object.assign({},pv.presence,{gone:1});pv.updatedAt=Date.now();pv.lastHeard=Date.now()-4000;notifyPeers()}
        });
        var mine=ch;
        ch.subscribe(function(status){
          if(left||mine!==ch)return;
          if(status==='SUBSCRIBED'){
            connected=true;subscribed=true;notifyConn();
            rawSend('hello',{k:myKey});
            sendNow();
            startTimers();
          }else if(status==='CLOSED'||status==='CHANNEL_ERROR'||status==='TIMED_OUT'){
            connected=false;subscribed=false;notifyConn();
          }
        });
      }
      setup();
      return Promise.resolve({
        presence:function(patch){
          try{
            for(var k in patch){if(patch[k]===null)delete myPres[k];else myPres[k]=patch[k]}
            sendSoon();notifyPeers();
          }catch(e){}
          return Promise.resolve();
        },
        onPeers:function(fn){
          peerFns.push(fn);
          setTimeout(function(){try{fn(snapshot())}catch(e){}},0);
          return function(){var i=peerFns.indexOf(fn);if(i>=0)peerFns.splice(i,1)};
        },
        onConnection:function(fn){
          connFns.push(fn);
          setTimeout(function(){try{fn(connected)}catch(e){}},0);
          return function(){var i=connFns.indexOf(fn);if(i>=0)connFns.splice(i,1)};
        },
        connected:function(){return connected},
        // Has the server answered this phone since that moment? "connected" stays true for up to a minute after a phone goes offline, so ask the server; the answer arrives through onConnection.
        answered:function(since){
          if(heardAt>=since)return true;
          var s=null;try{s=getClient().realtime.socketAdapter.getSocket()}catch(e){}
          if(!s||!s.ping){if(connected)heardAt=Date.now();return connected} // no way to ask
          if(Date.now()-askedAt>2000){askedAt=Date.now();s.ping(function(){heardAt=Date.now();notifyConn()})}
          return false;
        },
        // The last time anything came in over this line.
        heardAt:function(){return heardAt},
        // The line looks open but the server does not answer: do now what the library does when its own check gives up, up to 50 seconds later.
        renew:function(){
          if(left||!connected)return;
          try{var s=getClient().realtime.socketAdapter.getSocket();s.pendingHeartbeatRef=s.pendingHeartbeatRef||s.makeRef();s.heartbeatTimeout()}catch(e){}
        },
        reconnect:function(){
          if(connected||left)return;
          try{var r=getClient().removeChannel(ch);if(r&&r.catch)r.catch(function(){})}catch(e){}
          subscribed=false;
          setup();
        },
        // quiet: without a goodbye. The last state goes out before the goodbye, so nobody judges by an older one.
        leave:function(quiet){
          if(left)return Promise.resolve();
          if(!quiet){if(subscribed)sendNow();rawSend('bye',{k:myKey})}
          left=true;
          if(sendTimer){clearTimeout(sendTimer);sendTimer=null}
          clearInterval(hbTimer);clearInterval(sweepTimer);hbTimer=sweepTimer=null;
          connected=false;subscribed=false;
          var old=ch;
          setTimeout(function(){try{var r=getClient().removeChannel(old);if(r&&r.catch)r.catch(function(){})}catch(e){}},400);
          return Promise.resolve();
        }
      });
    }
  };
};
window.makeSupabaseQueue=function(cfg){
  function getClient(){return hlSharedClient(cfg)}
  var ch=null,cbs=[],subscribed=false,left=false,pending=null;
  function rawSend(payload){
    try{var r=ch.send({type:'broadcast',event:'open',payload:payload});if(r&&r.catch)r.catch(function(){})}catch(e){}
  }
  return {
    join:function(){
      if(ch||left)return;
      ch=getClient().channel('hl-queue-v1',{config:{broadcast:{self:false}}});
      ch.on('broadcast',{event:'open'},function(m){
        var pl=m&&m.payload;if(!pl||typeof pl!=='object')return;
        cbs.slice().forEach(function(f){try{f(pl)}catch(e){}});
      });
      var mine=ch;
      ch.subscribe(function(status){
        if(left||mine!==ch)return;
        if(status==='SUBSCRIBED'){subscribed=true;if(pending){var p=pending;pending=null;rawSend(p)}}
        else if(status==='CLOSED'||status==='CHANNEL_ERROR'||status==='TIMED_OUT')subscribed=false;
      });
    },
    announce:function(obj){
      if(left||!ch)return;
      if(subscribed)rawSend(obj);else pending=obj;
    },
    onOpen:function(cb){cbs.push(cb)},
    leave:function(){
      if(left)return;
      left=true;subscribed=false;cbs=[];pending=null;
      var old=ch;
      if(old)setTimeout(function(){try{var r=getClient().removeChannel(old);if(r&&r.catch)r.catch(function(){})}catch(e){}},200);
    }
  };
};
