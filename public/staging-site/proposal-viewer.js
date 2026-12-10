(() => {
  "use strict";
  const API="https://stagingapi.thelolabooth.com";
  const params=new URLSearchParams(location.search);
  const token=params.get("token")||location.pathname.split("/").filter(Boolean).pop();
  const statusEl=document.getElementById("status");
  const frame=document.getElementById("proposalFrame");
  const download=document.getElementById("downloadBtn");
  const acceptCard=document.getElementById("acceptCard");
  const acceptCopy=document.getElementById("acceptanceCopy");
  const acceptName=document.getElementById("acceptName");
  const acceptNotice=document.getElementById("acceptNotice");
  const acceptButtons=[document.getElementById("acceptTop"),document.getElementById("acceptBtn"),document.getElementById("acceptMobile")];
  const mobileTotal=document.getElementById("mobileTotal");
  let proposal=null;

  const money=v=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(v||0));
  const canAccept=()=>proposal&&!proposal.view_only&&["SENT","VIEWED"].includes(proposal.status);

  function setAcceptState(){
    const enabled=canAccept();
    const viewOnly=Boolean(proposal?.view_only);
    acceptButtons.forEach(b=>b.hidden=viewOnly);
    document.getElementById("mobileSticky").style.visibility=viewOnly?"hidden":"";
    if(viewOnly){statusEl.textContent="Proposal copy — for review only. The primary client receives the acceptance link.";statusEl.className="status";}
    acceptCard.style.display=enabled?"block":"none";
    acceptButtons.forEach(b=>b.disabled=!enabled);
    if(proposal?.status==="ACCEPTED"){
      statusEl.textContent="This proposal has been accepted.";
      statusEl.className="status success";
    }
  }

  async function load(){
    if(!token){statusEl.textContent="This proposal link is incomplete.";statusEl.className="status error";return;}
    try{
      const [dataRes,previewRes]=await Promise.all([
        fetch(`${API}/api/public/proposals/${encodeURIComponent(token)}`,{headers:{Accept:"application/json"},cache:"no-store"}),
        fetch(`${API}/api/public/proposals/${encodeURIComponent(token)}/preview`,{headers:{Accept:"text/html"},cache:"no-store"})
      ]);
      if(!dataRes.ok||!previewRes.ok)throw new Error("This proposal is unavailable or the secure link has expired.");
      const data=await dataRes.json();
      proposal=data.proposal;
      if(data.acceptanceWording)acceptCopy.textContent=data.acceptanceWording;
      const html=await previewRes.text();
      frame.srcdoc=html;
      download.href=`${API}/api/public/proposals/${encodeURIComponent(token)}/pdf`;
      download.removeAttribute("aria-disabled");
      statusEl.textContent=[proposal.proposal_number,proposal.event_name||proposal.event_type,proposal.status].filter(Boolean).join(" · ");
      mobileTotal.textContent=`${proposal.proposal_number||"Proposal"} · ${money(proposal.total||proposal.pricing_snapshot?.total)}`;
      setAcceptState();
    }catch(err){
      statusEl.textContent=err.message||"We could not load this proposal.";
      statusEl.className="status error";
      frame.style.display="none";
    }
  }

  async function accept(){
    if(!canAccept())return;
    if(!acceptName.value.trim()){acceptNotice.textContent="Please enter your full name.";acceptNotice.className="notice error";acceptName.focus();return;}
    acceptButtons.forEach(b=>b.disabled=true);acceptNotice.textContent="Confirming acceptance…";acceptNotice.className="notice";
    try{
      const r=await fetch(`${API}/api/public/proposals/${encodeURIComponent(token)}/accept`,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({acceptedByName:acceptName.value.trim()})});
      const data=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(data?.error?.message||"We could not accept this proposal.");
      proposal={...proposal,...data.proposal,status:"ACCEPTED"};
      acceptNotice.textContent="Accepted. Thank you. The LOLA team will follow up with your next steps.";
      acceptNotice.className="notice success";
      setAcceptState();
    }catch(err){
      acceptNotice.textContent=err.message||"We could not accept this proposal.";
      acceptNotice.className="notice error";
      acceptButtons.forEach(b=>b.disabled=false);
    }
  }

  document.getElementById("acceptTop").addEventListener("click",()=>{acceptCard.scrollIntoView({behavior:"smooth",block:"center"});acceptName.focus();});
  document.getElementById("acceptMobile").addEventListener("click",()=>{acceptCard.scrollIntoView({behavior:"smooth",block:"center"});acceptName.focus();});
  document.getElementById("acceptBtn").addEventListener("click",accept);
  load();
})();
