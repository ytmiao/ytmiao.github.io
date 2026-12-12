/**
 * ScreenContentAnimator - 统一管理所有Canvas纹理的内容绘制和过渡
 * 从 game.js 提取的 Canvas 绘制函数，封装为统一接口
 */
(function(){
'use strict';

// 内容类型枚举
const CONTENT={
  // 电视
  TV_STANDBY:'tv-standby',TV_NEWS:'tv-news',TV_CASTING:'tv-casting',
  TV_MUSIC_VIS:'tv-music-vis',TV_DOORBELL:'tv-doorbell',
  // 车机
  CAR_OFF:'car-off',CAR_NAV:'car-nav',CAR_DESKTOP:'car-desktop',
  CAR_CALL:'car-call',CAR_MUSIC:'car-music',CAR_VOICE:'car-voice',
  CAR_CAMERA:'car-camera',CAR_CONNECTED:'car-connected',CAR_PIN:'car-pin',
  // 电脑
  PC_OFF:'pc-off',PC_MIRROR:'pc-mirror',PC_CLIPBOARD:'pc-clipboard',
  // 会议大屏
  MEET_OFF:'meet-off',MEET_PPT:'meet-ppt',
  // 平板
  TABLET_OFF:'tablet-off',TABLET_APP:'tablet-app',
};

class ScreenContentAnimator{
  constructor(){
    this.screens={};
    this.activeContent={};
    this.transitioning={};
  }

  /** 注册一个屏幕 */
  register(id,canvas,ctx,tex){
    this.screens[id]={canvas,ctx,tex};
    this.activeContent[id]=null;
    this.transitioning[id]=null;
  }

  /** 切换屏幕内容（带0.4秒淡入淡出过渡） */
  setContent(id,contentType,options){
    const scr=this.screens[id];
    if(!scr)return;
    this.activeContent[id]={type:contentType,options:options||{},startTime:performance.now()/1000};
    scr.tex.needsUpdate=true;
  }

  /** 每帧更新所有活跃Canvas纹理 */
  update(t){
    for(const id in this.screens){
      const scr=this.screens[id];
      const content=this.activeContent[id];
      if(!content)continue;
      const drawer=DRAWERS[content.type];
      if(drawer){
        drawer(scr.ctx,scr.canvas.width,scr.canvas.height,t,content.options);
        scr.tex.needsUpdate=true;
      }
    }
  }
}

// === 绘制函数注册表 ===
const DRAWERS={};

// --- 电视 ---
DRAWERS[CONTENT.TV_STANDBY]=function(c,w,h){
  c.fillStyle='#0a1520';c.fillRect(0,0,w,h);
  c.fillStyle='#1a3050';c.font='24px sans-serif';c.textAlign='center';
  c.fillText('电视',w/2,h/2-10);
  c.font='14px sans-serif';c.fillStyle='#2a4a6a';
  c.fillText('待机中',w/2,h/2+15);
};

DRAWERS[CONTENT.TV_CASTING]=function(c,w,h,t){
  c.fillStyle='#0a0a1a';c.fillRect(0,0,w,h);
  for(let i=0;i<8;i++){
    const hue=(t*50+i*45)%360;
    c.fillStyle=`hsl(${hue},70%,50%)`;
    const y=h/2+Math.sin(t*3+i*.8)*40;
    const bw=w/8;
    c.fillRect(i*bw+4,y-20,bw-8,40+Math.sin(t*2+i)*15);
  }
  c.fillStyle='rgba(0,0,0,.5)';c.fillRect(0,0,w,28);
  c.fillStyle='#FF6900';c.font='bold 14px sans-serif';c.textAlign='left';
  c.fillText('📱 投屏中 - 本人手机',10,18);
};

DRAWERS[CONTENT.TV_NEWS]=function(c,w,h,t){
  c.fillStyle='#1a1a2a';c.fillRect(0,0,w,h);
  // News ticker bar
  c.fillStyle='#cc2222';c.fillRect(0,h-35,w,35);
  c.fillStyle='#fff';c.font='bold 14px sans-serif';c.textAlign='left';
  const tickerText='早间新闻 | 智能汽车交付量突破50万台 | 互联系统 4.0发布 | 人车家全生态再升级...';
  const offset=(t*60)%(tickerText.length*10+w);
  c.fillText(tickerText,w-offset,h-14);
  // News anchor area
  c.fillStyle='#2a3a4a';c.fillRect(20,20,w-40,h-70);
  c.fillStyle='#fff';c.font='bold 18px sans-serif';c.textAlign='center';
  c.fillText('📺 早间新闻',w/2,60);
  c.font='14px sans-serif';c.fillStyle='#aaa';
  c.fillText('XIAOMI NEWS · LIVE',w/2,85);
  // Clock
  c.fillStyle='#FF6900';c.font='bold 16px sans-serif';c.textAlign='right';
  c.fillText('07:30',w-30,40);
};

DRAWERS[CONTENT.TV_MUSIC_VIS]=function(c,w,h,t){
  c.fillStyle='#0a0a15';c.fillRect(0,0,w,h);
  // Bars
  for(let i=0;i<32;i++){
    const barH=20+Math.abs(Math.sin(t*3+i*.4))*80+Math.sin(t*5+i*.2)*30;
    const hue=(i*8+t*20)%360;
    c.fillStyle=`hsl(${hue},60%,50%)`;
    c.fillRect(i*(w/32)+2,h-barH-30,w/32-4,barH);
  }
  c.fillStyle='rgba(0,0,0,.6)';c.fillRect(0,h-30,w,30);
  c.fillStyle='#fff';c.font='12px sans-serif';c.textAlign='center';
  c.fillText('🎵 Chrome Velocity - Neon Drive',w/2,h-10);
};

DRAWERS[CONTENT.TV_DOORBELL]=function(c,w,h,t){
  c.fillStyle='#1a1a1a';c.fillRect(0,0,w,h);
  // Main content (whatever was playing)
  c.fillStyle='#2a2a3a';c.fillRect(0,0,w,h);
  c.fillStyle='#555';c.font='14px sans-serif';c.textAlign='center';
  c.fillText('正在播放...',w/2,h/2);
  // PiP doorbell camera (top-right)
  const pw=w*.35,ph=h*.4,px=w-pw-10,py=10;
  c.fillStyle='#1a2a1a';c.fillRect(px,py,pw,ph);
  c.fillStyle='#3a4a3a';c.fillRect(px+5,py+5,pw-10,ph-10);
  // Door outline
  c.strokeStyle='#5a6a5a';c.lineWidth=2;
  c.strokeRect(px+pw/2-15,py+ph/2-20,30,40);
  // Person silhouette
  c.fillStyle='#8a9a8a';c.beginPath();c.arc(px+pw/2,py+ph/2-10,8,0,Math.PI*2);c.fill();
  // REC
  c.fillStyle=Math.sin(t*3)>.3?'#ff3333':'transparent';
  c.beginPath();c.arc(px+10,py+10,4,0,Math.PI*2);c.fill();
  c.fillStyle='#fff';c.font='10px sans-serif';c.textAlign='left';
  c.fillText('🔔 门铃',px+20,py+14);
};

// --- 车机 ---
DRAWERS[CONTENT.CAR_OFF]=function(c,w,h){
  c.fillStyle='#080810';c.fillRect(0,0,w,h);
};

DRAWERS[CONTENT.CAR_NAV]=function(c,w,h,t){
  c.fillStyle='#0f1a25';c.fillRect(0,0,w,h);
  c.strokeStyle='#2a3a4a';c.lineWidth=12;
  c.beginPath();c.moveTo(40,h-30);c.lineTo(w-40,30);c.stroke();
  c.beginPath();c.moveTo(20,h/2);c.lineTo(w-20,h/2);c.stroke();
  c.beginPath();c.moveTo(w/2,10);c.lineTo(w/2,h-10);c.stroke();
  c.strokeStyle='#3388ff';c.lineWidth=4;c.setLineDash([8,4]);
  c.beginPath();c.moveTo(60,h-40);c.quadraticCurveTo(w/2,h/2,w-60,40);c.stroke();
  c.setLineDash([]);
  const progress=(t*0.15)%1;
  const dx=60+(w-120)*progress;
  const dy=(h-40)-(h-80)*progress+Math.sin(progress*Math.PI)*-30;
  c.fillStyle='#3388ff';c.beginPath();c.arc(dx,dy,6,0,Math.PI*2);c.fill();
  c.fillStyle='#88bbff';c.beginPath();c.arc(dx,dy,3,0,Math.PI*2);c.fill();
  c.fillStyle='#ff4444';c.font='18px sans-serif';c.fillText('📍',w-70,35);
  c.fillStyle='rgba(0,0,0,.6)';c.fillRect(0,0,w,24);
  c.fillStyle='#3388ff';c.font='bold 12px sans-serif';c.textAlign='left';
  c.fillText('🗺️ 导航中 → 办公园区  3.2km',8,16);
};

DRAWERS[CONTENT.CAR_DESKTOP]=function(c,w,h){
  c.fillStyle='#1a1a2a';c.fillRect(0,0,w,h);
  const icons=['📱','💬','🎵','📷','🎮','📺','🗺️','⚙️'];
  const names=['手机','微信','音乐','相机','游戏','视频','地图','设置'];
  c.font='22px sans-serif';c.textAlign='center';
  for(let i=0;i<8;i++){
    const col=i%4,row=Math.floor(i/4);
    const ix=60+col*80,iy=55+row*95;
    c.fillStyle='rgba(255,255,255,.06)';
    c.fillRect(ix-25,iy-25,50,50);
    c.fillText(icons[i],ix,iy+8);
    c.fillStyle='#aaa';c.font='10px sans-serif';c.fillText(names[i],ix,iy+35);
    c.font='22px sans-serif';
  }
  c.fillStyle='rgba(0,0,0,.6)';c.fillRect(0,0,w,24);
  c.fillStyle='#FF6900';c.font='bold 11px sans-serif';c.textAlign='left';
  c.fillText('🖥️ 妙享桌面 - 本人手机',8,16);
};

DRAWERS[CONTENT.CAR_CALL]=function(c,w,h){
  c.fillStyle='#1a1a2a';c.fillRect(0,0,w,h);
  c.fillStyle='#333';c.beginPath();c.arc(w/2,70,30,0,Math.PI*2);c.fill();
  c.fillStyle='#fff';c.font='28px sans-serif';c.textAlign='center';c.fillText('👤',w/2,80);
  c.font='16px sans-serif';c.fillText('张三',w/2,120);
  c.font='12px sans-serif';c.fillStyle='#888';c.fillText('微信语音通话',w/2,140);
  c.fillStyle='#22cc44';c.beginPath();c.arc(w/2-50,h-40,20,0,Math.PI*2);c.fill();
  c.fillStyle='#ff3333';c.beginPath();c.arc(w/2+50,h-40,20,0,Math.PI*2);c.fill();
  c.fillStyle='#fff';c.font='16px sans-serif';
  c.fillText('📞',w/2-50,h-35);c.fillText('📵',w/2+50,h-35);
};

DRAWERS[CONTENT.CAR_CONNECTED]=function(c,w,h){
  c.fillStyle='#0f1520';c.fillRect(0,0,w,h);
  c.fillStyle='#FF6900';c.font='36px sans-serif';c.textAlign='center';
  c.fillText('📱',w/2-60,h/2+10);
  c.fillStyle='#44aaee';c.fillText('🚗',w/2+60,h/2+10);
  c.strokeStyle='#FF6900';c.lineWidth=2;c.setLineDash([6,4]);
  c.beginPath();c.moveTo(w/2-35,h/2);c.lineTo(w/2+35,h/2);c.stroke();c.setLineDash([]);
  c.fillStyle='#fff';c.font='14px sans-serif';
  c.fillText('本人手机 已自动连接',w/2,h/2+45);
  c.fillStyle='#FF6900';c.font='11px sans-serif';
  c.fillText('互联 · 无感连接',w/2,h/2+65);
};

DRAWERS[CONTENT.CAR_PIN]=function(c,w,h){
  c.fillStyle='#0f1520';c.fillRect(0,0,w,h);
  const apps=[{icon:'💬',name:'微信'},{icon:'🎵',name:'音乐'},{icon:'📹',name:'抖音'},{icon:'🗺️',name:'高德'},{icon:'📷',name:'相机'},{icon:'🎮',name:'游戏'}];
  c.font='22px sans-serif';c.textAlign='center';
  apps.forEach((a,i)=>{
    const col=i%3,row=Math.floor(i/3);
    const ax=80+col*120,ay=55+row*95;
    c.fillStyle='rgba(255,255,255,.06)';
    c.fillRect(ax-28,ay-28,56,56);
    c.fillText(a.icon,ax,ay+8);
    c.fillStyle='#aaa';c.font='10px sans-serif';c.fillText(a.name,ax,ay+35);
    c.font='22px sans-serif';
  });
  c.fillStyle='rgba(0,0,0,.6)';c.fillRect(0,0,w,24);
  c.fillStyle='#FF6900';c.font='bold 11px sans-serif';c.textAlign='left';
  c.fillText('📌 PIN应用 - 手机应用秒变车机原生',8,16);
};

DRAWERS[CONTENT.CAR_VOICE]=function(c,w,h,t,opts){
  c.fillStyle='#0a0f18';c.fillRect(0,0,w,h);
  c.strokeStyle='#FF6900';c.lineWidth=2;c.beginPath();
  for(let x=0;x<w;x+=3){
    const y=h/2+Math.sin(x*.03+t*5)*20*Math.sin(x*.01)*Math.cos(t*3);
    x===0?c.moveTo(x,y):c.lineTo(x,y);
  }
  c.stroke();
  c.fillStyle='#fff';c.font='14px sans-serif';c.textAlign='center';
  c.fillText(opts.text||'"语音助手，导航去最近的咖啡店"',w/2,h-50);
  c.fillStyle='#FF6900';c.font='bold 12px sans-serif';
  c.fillText('🎙️ 语音助手 · 正在聆听',w/2,35);
};

DRAWERS[CONTENT.CAR_CAMERA]=function(c,w,h,t){
  c.fillStyle='#1a1a1a';c.fillRect(0,0,w,h);
  c.fillStyle='#2a2520';c.fillRect(20,30,w-40,h-60);
  c.fillStyle='#4a4030';c.fillRect(40,80,80,50);
  c.fillStyle='#3a3a4a';c.fillRect(200,50,100,70);
  c.fillStyle='#f0e0c0';c.fillRect(60,50,20,30);
  c.fillStyle=Math.sin(t*3)>.3?'#ff3333':'transparent';
  c.beginPath();c.arc(40,20,5,0,Math.PI*2);c.fill();
  c.fillStyle='#fff';c.font='11px sans-serif';c.textAlign='left';c.fillText('REC · 客厅摄像头',52,24);
  c.fillStyle='rgba(0,0,0,.7)';c.fillRect(0,h-28,w,28);
  c.fillStyle='#FF6900';c.font='bold 11px sans-serif';
  c.fillText('🏠 智能家居 · 实时画面',8,h-10);
  c.fillStyle='#44aaee';c.textAlign='right';c.fillText('🔔 门铃 · 对讲',w-8,h-10);
};

DRAWERS[CONTENT.CAR_MUSIC]=function(c,w,h,t){
  c.fillStyle='#0f1018';c.fillRect(0,0,w,h);
  c.fillStyle='#1a2a3a';c.fillRect(w/2-40,30,80,80);
  c.fillStyle='#FF6900';c.font='36px sans-serif';c.textAlign='center';c.fillText('🎵',w/2,80);
  c.fillStyle='#fff';c.font='14px sans-serif';c.fillText('Chrome Velocity - Neon Drive',w/2,135);
  c.fillStyle='#888';c.font='11px sans-serif';c.fillText('Synthwave · 2024',w/2,155);
  const prog=(t*.08)%1;
  c.fillStyle='#333';c.fillRect(40,175,w-80,4);
  c.fillStyle='#FF6900';c.fillRect(40,175,(w-80)*prog,4);
  c.fillStyle='#fff';c.font='20px sans-serif';
  c.fillText('⏮',w/2-60,h-25);c.fillText('⏸',w/2,h-25);c.fillText('⏭',w/2+60,h-25);
  c.fillStyle='#FF6900';c.font='10px sans-serif';c.fillText('📱 从手机无缝接续',w/2,h-5);
};

// --- 电脑 ---
DRAWERS[CONTENT.PC_OFF]=function(c,w,h){c.fillStyle='#080810';c.fillRect(0,0,w,h)};

DRAWERS[CONTENT.PC_MIRROR]=function(c,w,h){
  c.fillStyle='#1a1a2a';c.fillRect(0,0,w,h);
  const icons=['📱','💬','📷','🎵','⚙️','🗺️'];
  c.font='18px sans-serif';c.textAlign='center';
  icons.forEach((ic,i)=>{
    const col=i%3,row=Math.floor(i/3);
    c.fillStyle='rgba(255,255,255,.05)';
    c.fillRect(30+col*70,30+row*70,55,55);
    c.fillText(ic,57+col*70,65+row*70);
  });
  c.fillStyle='rgba(0,0,0,.5)';c.fillRect(0,h-22,w,22);
  c.fillStyle='#FF6900';c.font='10px sans-serif';c.textAlign='left';
  c.fillText('📱 互联 · 手机镜像',5,h-8);
};

DRAWERS[CONTENT.PC_CLIPBOARD]=function(c,w,h,t){
  c.fillStyle='#1a1a2a';c.fillRect(0,0,w,h);
  c.fillStyle='#fff';c.font='16px sans-serif';c.textAlign='center';
  c.fillText('📋 已粘贴',w/2,h/2-10);
  c.fillStyle='#aaa';c.font='12px sans-serif';
  c.fillText('"会议室在3楼左转"',w/2,h/2+15);
  c.fillStyle='#22cc44';c.font='10px sans-serif';
  c.fillText('✅ 来自本人手机的剪贴板',w/2,h/2+35);
};

// --- 会议大屏 ---
DRAWERS[CONTENT.MEET_OFF]=function(c,w,h){c.fillStyle='#080810';c.fillRect(0,0,w,h)};

DRAWERS[CONTENT.MEET_PPT]=function(c,w,h,t){
  c.fillStyle='#f0f0f5';c.fillRect(0,0,w,h);
  c.fillStyle='#FF6900';c.font='bold 20px sans-serif';c.textAlign='center';
  c.fillText('Q3 业务回顾',w/2,40);
  c.fillStyle='#333';c.font='12px sans-serif';
  c.fillText('人车家全生态',w/2,60);
  // Bar chart
  const bars=[.6,.8,.5,.9,.7];
  bars.forEach((v,i)=>{
    c.fillStyle=i===3?'#FF6900':'#88aacc';
    c.fillRect(40+i*50,h-30-v*80,35,v*80);
  });
  c.fillStyle='#666';c.font='9px sans-serif';c.textAlign='center';
  ['Q1','Q2','Q3','Q4','预测'].forEach((l,i)=>c.fillText(l,57+i*50,h-15));
};

// --- 平板 ---
DRAWERS[CONTENT.TABLET_OFF]=function(c,w,h){c.fillStyle='#080810';c.fillRect(0,0,w,h)};

DRAWERS[CONTENT.TABLET_APP]=function(c,w,h){
  c.fillStyle='#1a1a2a';c.fillRect(0,0,w,h);
  c.fillStyle='#FF6900';c.font='24px sans-serif';c.textAlign='center';
  c.fillText('📱',w/2,h/2-5);
  c.fillStyle='#fff';c.font='12px sans-serif';
  c.fillText('应用接力 · 继续使用',w/2,h/2+20);
  c.fillStyle='#aaa';c.font='10px sans-serif';
  c.fillText('从本人手机流转',w/2,h/2+38);
};

// 挂载到全局
window.NarrativeDemo=window.NarrativeDemo||{};
window.NarrativeDemo.ScreenContentAnimator=ScreenContentAnimator;
window.NarrativeDemo.CONTENT=CONTENT;

})();
