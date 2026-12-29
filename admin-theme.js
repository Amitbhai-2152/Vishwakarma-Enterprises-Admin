/* Appearance preference only. No business data, requests or credentials. */
(function(){
  'use strict';
  const root=document.documentElement;
  const key='ve-admin-theme-v1';
  const isolated=/^\/workspace-preview(?:\.html)?\/?$/.test(location.pathname);
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  let explicit=null;
  if(!isolated){try{const value=localStorage.getItem(key);if(value==='dark'||value==='light')explicit=value;}catch{}}
  function apply(){
    const dark=(explicit|| (media.matches?'dark':'light'))==='dark';
    root.dataset.veTheme=dark?'dark':'light';
    for(const button of document.querySelectorAll('[data-ve-theme-toggle]')){
      button.setAttribute('aria-pressed',String(dark));
      button.title=dark?'Switch to light mode':'Switch to dark mode';
    }
  }
  apply();
  function bind(){
    for(const button of document.querySelectorAll('[data-ve-theme-toggle]')){
      button.hidden=false;
      button.addEventListener('click',()=>{
        explicit=root.dataset.veTheme==='dark'?'light':'dark';
        if(!isolated){try{localStorage.setItem(key,explicit);}catch{}}
        apply();
      });
    }
    apply();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
  media.addEventListener?.('change',()=>{if(!explicit)apply();});
  if(!isolated){
    window.addEventListener('storage',event=>{
      if(event.key!==key)return;
      explicit=event.newValue==='dark'||event.newValue==='light'?event.newValue:null;apply();
    });
    window.addEventListener('pageshow',event=>{
      if(!event.persisted)return;
      try{const value=localStorage.getItem(key);explicit=value==='dark'||value==='light'?value:null;apply();}catch{}
    });
  }
})();
