// Keep the notice and instructions inside the one-file app, including file: copies.
function setupPrivacyPanel(wrapper){
  const panel=document.createElement("dialog");
  panel.id="casePrivacyPanel";
  panel.setAttribute("aria-labelledby","privacyTitle");
  panel.innerHTML=`
    <header><h2 id="privacyTitle">Privacy &amp; sharing</h2>
      <button type="button" id="privacyClose" autofocus>Close</button></header>
    <div class="privacy-copy">
      <p><strong>Use fictional data only.</strong> Keep client, personal, proprietary and restricted information out of this training tool. Have an analyst verify the assumptions and arithmetic before using results in a decision.</p>
      <h3>What this browser keeps</h3>
      <p>CASE calculates estimates here and tries to save your working estimate, preferences and named scenarios in this browser profile. It also saves up to six recent runs and a separate pinned baseline when storage is available.</p>
      <p>Diagnostics keeps a separate review library of completed runs, inputs, notes and trial totals until removed or reset. Full review files include all this evidence. Export needed records individually before changing versions or profiles.</p>
      <p>Someone using the same profile could reopen your work. Other pages on this site share its browser storage boundary. Use a dedicated profile and edit in one tab. Clearing site data or ending a private session can erase your only copy.</p>
      <h3>Network activity</h3>
      <p id="privacyNetwork"></p>
      <h3>Before sharing a file</h3>
      <p>In Charts, choose <strong>Download summary only</strong> for aggregate results without the model. Even totals may be sensitive. The full decision report embeds an editable estimate. CSV exports, comparison files, packages and recovery copies can disclose inputs, notes or changes.</p>
      <h3>Remove saved work</h3>
      <p>Back up only what you want to keep. Close other CASE tabs. Open <strong>Diagnostics</strong>, expand <strong>Input checklist and developer details</strong>, then <strong>Diagnostics</strong> and choose <strong>Reset saved data</strong>. Reset example only replaces the working model. Delete any downloaded copies separately.</p>
      <h3>Questions and accessibility</h3>
      <p>For general inquiries, see the <a href="https://github.com/pcasey5216" rel="noopener noreferrer" target="_blank">owner’s GitHub profile (opens a new tab)</a>. For an accessibility issue, describe the step, browser and expected behavior using a fictional example.</p>
      <p>A private security reporting address has not been designated. Keep estimates, diagnostics and security details out of public posts. Ask for a private channel before sharing details.</p>
    </div>`;
  wrapper.append(panel);
  const online=/^https?:$/.test(location.protocol);
  let message=online
    ? "Your browser requests this page from the host. The host can log requests. GitHub Pages logs visitors’ IP addresses for security."
    : "This copy opens from a file. Calculations work offline.";
  /* CASE companion start */
  if(online) message+=" Preview working estimate requests the public example from the same site.";
  /* CASE companion end */
  panel.querySelector("#privacyNetwork").textContent=message+
    " CASE does not upload your estimate during calculation. Opening external links contacts those sites.";
  const opener=wrapper.querySelector("#casePrivacy");
  opener.onclick=()=>{panel.showModal();panel.scrollTop=0;};
  panel.querySelector("#privacyClose").onclick=()=>panel.close();
  panel.addEventListener("close",()=>opener.focus({preventScroll:true}));
}
