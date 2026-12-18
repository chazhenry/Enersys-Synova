import {useEffect,useState,type RefObject} from 'react';

const KEY='synova.assistant-width';
const DEFAULT_WIDTH=336;
const MIN_WIDTH=240;
export function PanelSplitter({container}:{container:RefObject<HTMLElement|null>}){
  const [width,setWidth]=useState(()=>{try{const n=Number(localStorage.getItem(KEY));return Number.isFinite(n)&&n>=MIN_WIDTH?Math.min(1600,n):DEFAULT_WIDTH;}catch{return DEFAULT_WIDTH;}});
  const [maximum,setMaximum]=useState(800);
  const [dragging,setDragging]=useState(false);
  const maxWidth=()=>{const root=container.current;const left=root?.querySelector('.tools-panel')?.getBoundingClientRect().width??278;return Math.max(MIN_WIDTH,(root?.clientWidth??1440)-left-307);};
  const resize=(next:number)=>setWidth(Math.round(Math.max(MIN_WIDTH,Math.min(maxWidth(),next))));
  useEffect(()=>{
    container.current?.style.setProperty('--assistant-width',`${width}px`);
    try{localStorage.setItem(KEY,String(width));}catch{/* Browser preferences are optional. */}
  },[container,width]);
  useEffect(()=>{
    const update=()=>{const max=maxWidth();setMaximum(max);if(window.innerWidth>870)setWidth(w=>Math.min(w,max));};
    update();window.addEventListener('resize',update);
    return()=>window.removeEventListener('resize',update);
  },[container]);
  useEffect(()=>{if(!dragging)return;const before=document.body.style.cursor;document.body.style.cursor='col-resize';return()=>{document.body.style.cursor=before;};},[dragging]);
  return <div className={`panel-splitter ${dragging?'dragging':''}`} role="separator" aria-label="Resize simulator and assistant" aria-orientation="vertical" aria-valuemin={MIN_WIDTH} aria-valuemax={maximum} aria-valuenow={width} tabIndex={0} title="Drag to resize simulator and assistant. Double-click to reset."
    onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);}}
    onPointerMove={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId))return;const right=container.current?.getBoundingClientRect().right;if(right!==undefined)resize(right-e.clientX-3.5);}}
    onPointerUp={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);setDragging(false);}}
    onPointerCancel={()=>setDragging(false)} onDoubleClick={()=>resize(DEFAULT_WIDTH)}
    onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();resize(e.key==='Home'?MIN_WIDTH:e.key==='End'?maxWidth():width+(e.key==='ArrowLeft'?20:-20));}}}><span/></div>;
}
