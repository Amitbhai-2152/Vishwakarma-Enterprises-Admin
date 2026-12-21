/* Complaint-only GSAP choreography. No data, requests, navigation or state changes. */
(() => {
  'use strict';
  const g = window.gsap;
  if (!g || typeof g.timeline !== 'function' || !window.matchMedia) return;
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const groups = new Map();
  const find = (selector, root = document) => [...root.querySelectorAll(selector)]
    .filter(el => !el.closest('[hidden]'));
  const refresh = () => {
    if (preference.matches) {
      for (const tl of [...groups.values()]) { tl.progress(1); tl.kill(); }
      groups.clear();
    }
    document.documentElement.classList.toggle('complaint-gsap', !preference.matches);
  };
  refresh();
  preference.addEventListener?.('change', refresh);
  function play(key, build) {
    if (preference.matches || document.hidden) return;
    try {
      const old = groups.get(key);
      if (old) { old.progress(1); old.kill(); }
      const tl = g.timeline({paused:true, defaults:{ease:'power3.out',clearProps:'transform,opacity',overwrite:'auto'}});
      groups.set(key,tl);
      tl.eventCallback('onComplete',()=>{if(groups.get(key)===tl) groups.delete(key)});
      build(tl);
      if (tl.duration()) tl.play(0);
      else groups.delete(key);
    } catch {
      // A missing or incompatible animation engine must never impede a complaint.
      const tl = groups.get(key);
      if(tl){try{tl.progress(1);tl.kill()}catch{}groups.delete(key)}
      document.documentElement.classList.remove('complaint-gsap');
    }
  }
  function rise(tl,targets,position=0,options={}) {
    if (targets.length) tl.fromTo(targets,{y:options.y??14,opacity:options.opacity??.35},
      {y:0,opacity:1,duration:options.duration??.48,stagger:options.stagger??.045},position);
  }
  function pop(tl,targets,position=0,scale=.8) {
    if(targets.length) tl.fromTo(targets,{scale,opacity:.5},
      {scale:1,opacity:1,duration:.55,ease:'back.out(1.65)',stagger:.055},position);
  }
  const scenes = {
    customerStart: tl => {
      rise(tl,find('.hero'),0,{y:16,duration:.55});
      pop(tl,find('.hero-icon'),.14,.7);
      rise(tl,find('#formCard'),.12,{y:18});
      rise(tl,find('#form > label'),.24,{stagger:.06,y:9});
      rise(tl,find('#submit'),.47,{y:7});
    },
    customerSuccess: tl => {
      rise(tl,find('#success'),0,{y:18,duration:.48});
      pop(tl,find('#success .check'),.12,.5);
      pop(tl,find('#success .check span'),.22,.65);
      rise(tl,find('#success h2, #success > p, .receipt-box, .follow, #copy, #again'),.22,{stagger:.075,y:12});
    },
    customerAgain: tl => {
      rise(tl,find('#formCard'),0,{y:10});
      rise(tl,find('#form > label'),.08,{stagger:.045,y:8});
    },
    adminStart: tl => {
      rise(tl,find('.heading, .banner'),0,{stagger:.07});
      rise(tl,find('.metrics section'),.12,{stagger:.085,y:18});
      rise(tl,find('.workspace > .panel'),.25,{stagger:.085,y:16});
    },
    adminList: tl => {
      rise(tl,find('#list .record').slice(0,12),0,{y:10,stagger:.028,duration:.34});
      pop(tl,find('.metrics strong'),0,.94);
    },
    adminDetail: tl => {
      rise(tl,find('#selected > .title-row, #selected .contact-card, #selected .description, #selected .deadlines, #selected .step-area'),0,{y:10,stagger:.055,duration:.36});
      pop(tl,find('#selected #state, #selected .contact-avatar'),.08,.85);
    },
    adminNew: tl => rise(tl,find('#newPanel'),0,{y:12}),
    adminDraft: tl => rise(tl,find('#draft'),0,{y:12}),
    adminNotice: tl => rise(tl,find('#message:not(:empty)'),0,{y:6,duration:.3}),
    customerCopy: tl => pop(tl,find('#copyStatus:not(:empty)'),0,.92)
  };
  window.VEComplaintMotion = Object.freeze({
    run(name) { if(Object.hasOwn(scenes,name)) play(name,scenes[name]); }
  });
})();
