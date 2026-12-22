/* Remember which tests have been ticked off, on this device only. */
'use strict';

const boxes = [...document.querySelectorAll('.cards input')];
let ticked = [];
try { ticked = JSON.parse(localStorage.getItem('opencv-lab-ticked')) || []; } catch { /* storage blocked */ }

function count() {
    document.getElementById('progress').textContent = `${boxes.filter((b) => b.checked).length} of ${boxes.length} ticked`;
}
boxes.forEach((box) => {
    box.checked = ticked.includes(box.id);
    box.onchange = () => {
        try { localStorage.setItem('opencv-lab-ticked', JSON.stringify(boxes.filter((b) => b.checked).map((b) => b.id))); } catch { /* storage blocked */ }
        count();
    };
});
count();
