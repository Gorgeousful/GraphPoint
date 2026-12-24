(() => {
  function initTabGroup(tabSelector, queryParam) {
    const tabs = Array.from(document.querySelectorAll(tabSelector));
    if (!tabs.length) return;

    const panels = tabs.map((tab) => document.getElementById(tab.getAttribute("aria-controls")));

    function activate(targetTab) {
      tabs.forEach((tab, idx) => {
        const isSelected = tab === targetTab;
        tab.setAttribute("aria-selected", String(isSelected));
        tab.setAttribute("tabindex", isSelected ? "0" : "-1");

        const panel = panels[idx];
        if (!panel) return;
        panel.hidden = !isSelected;

        panel.querySelectorAll("video").forEach((video) => {
          if (isSelected) {
            if (video.dataset.autoplay === "true") {
              video.play().catch(() => {});
            }
          } else {
            video.pause();
          }
        });
      });
    }

    tabs.forEach((tab, idx) => {
      tab.addEventListener("click", () => activate(tab));
      tab.addEventListener("keydown", (e) => {
        let nextIdx = null;
        if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
        if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
        if (nextIdx !== null) {
          e.preventDefault();
          tabs[nextIdx].focus();
          activate(tabs[nextIdx]);
        }
      });
    });

    if (queryParam) {
      const val = new URLSearchParams(window.location.search).get(queryParam);
      const num = val ? parseInt(val, 10) : NaN;
      if (!Number.isNaN(num) && num >= 1 && num <= tabs.length) {
        activate(tabs[num - 1]);
      }
    }
  }

  initTabGroup("[data-cap-tab]", "cap");
  initTabGroup("[data-seq-tab]", "seq");
  initTabGroup("[data-res-tab]", "res");

  // Horizontal auto-drifting hero video reel
  function initHeroReel() {
    const reel = document.getElementById("hero-reel");
    const track = document.getElementById("hero-reel-track");
    if (!reel || !track) return;

    const prevBtn = reel.querySelector(".hero-reel-prev");
    const nextBtn = reel.querySelector(".hero-reel-next");
    const items = Array.from(track.querySelectorAll(".reel-item"));
    const videos = Array.from(track.querySelectorAll("video[data-reel-video]"));
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const DRIFT_PX_PER_SEC = 62;
    const EDGE_PAUSE_SEC = 0.8;
    let driftRaf = 0;
    let lastTs = null;
    let driftPos = track.scrollLeft;
    let driftDir = 1;
    let edgePauseLeft = 0;
    let driftStopped = false;
    let isHovered = false;
    let isVisible = !("IntersectionObserver" in window);

    function isOverVideoControls(video, event) {
      return video && video.controls && event.clientY >= video.getBoundingClientRect().bottom - 48;
    }

    function updateReelUI() {
      const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      const canLeft = track.scrollLeft > 2;
      const canRight = maxScroll - track.scrollLeft > 2;
      reel.classList.toggle("can-scroll-left", canLeft);
      reel.classList.toggle("can-scroll-right", canRight);
      if (prevBtn) prevBtn.hidden = !canLeft;
      if (nextBtn) nextBtn.hidden = !canRight;
    }

    function pauseDrift() {
      if (driftRaf) {
        cancelAnimationFrame(driftRaf);
        driftRaf = 0;
      }
      lastTs = null;
      track.classList.remove("is-drifting");
    }

    function stopDrift() {
      driftStopped = true;
      pauseDrift();
    }

    function tickDrift(ts) {
      if (driftStopped || isHovered || !isVisible || document.hidden || reducedMotion.matches) {
        pauseDrift();
        return;
      }
      const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      if (maxScroll <= 2) {
        pauseDrift();
        return;
      }
      if (lastTs === null) {
        lastTs = ts;
        driftPos = Math.min(maxScroll, Math.max(0, track.scrollLeft));
      } else {
        const dt = Math.min(0.1, (ts - lastTs) / 1000);
        lastTs = ts;
        driftPos = Math.min(maxScroll, Math.max(0, driftPos));
        if (edgePauseLeft > 0) {
          edgePauseLeft = Math.max(0, edgePauseLeft - dt);
        } else {
          driftPos += driftDir * DRIFT_PX_PER_SEC * dt;
          if (driftDir > 0 && driftPos >= maxScroll - 0.5) {
            driftPos = maxScroll;
            driftDir = -1;
            edgePauseLeft = EDGE_PAUSE_SEC;
          } else if (driftDir < 0 && driftPos <= 0.5) {
            driftPos = 0;
            driftDir = 1;
            edgePauseLeft = EDGE_PAUSE_SEC;
          }
        }
      }

      track.scrollLeft = driftPos;
      updateReelUI();
      driftRaf = requestAnimationFrame(tickDrift);
    }

    function syncDrift() {
      if (driftStopped || isHovered || !isVisible || document.hidden || reducedMotion.matches) {
        pauseDrift();
        return;
      }
      if (!driftRaf && track.scrollWidth - track.clientWidth > 2) {
        driftPos = track.scrollLeft;
        track.classList.add("is-drifting");
        driftRaf = requestAnimationFrame(tickDrift);
      }
    }

    function stepReel(dir) {
      stopDrift();
      const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      if (!items.length || maxScroll <= 0) return;
      const baseLeft = items[0].offsetLeft;
      const stops = items.map((item) => Math.min(maxScroll, Math.max(0, item.offsetLeft - baseLeft)));
      let target;
      if (dir > 0) {
        target = stops.find((pos) => pos > track.scrollLeft + 2);
        if (target === undefined) target = maxScroll;
      } else {
        target = [...stops].reverse().find((pos) => pos < track.scrollLeft - 2);
        if (target === undefined) target = 0;
      }
      track.scrollTo({
        left: target,
        behavior: reducedMotion.matches ? "auto" : "smooth",
      });
    }

    if (prevBtn) prevBtn.addEventListener("click", () => stepReel(-1));
    if (nextBtn) nextBtn.addEventListener("click", () => stepReel(1));

    track.addEventListener("scroll", updateReelUI, { passive: true });
    window.addEventListener("resize", () => {
      updateReelUI();
      syncDrift();
    });

    reel.addEventListener("pointerenter", () => {
      isHovered = true;
      pauseDrift();
    });
    reel.addEventListener("pointerleave", () => {
      isHovered = false;
      syncDrift();
    });

    track.addEventListener(
      "wheel",
      (e) => {
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) stopDrift();
      },
      { passive: true }
    );

    track.addEventListener("keydown", (e) => {
      if (e.target !== track) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        stepReel(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepReel(-1);
      }
    });

    // Pointer drag-to-scroll (preserve native video control bars)
    let dragState = null;
    track.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") {
        stopDrift();
        return;
      }
      if (e.button !== 0) return;
      const video = e.target.closest("video");
      if (isOverVideoControls(video, e)) {
        stopDrift();
        return;
      }
      dragState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startScroll: track.scrollLeft,
        moved: false,
      };
    });

    window.addEventListener("pointermove", (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const dx = e.clientX - dragState.startX;
      if (!dragState.moved && Math.abs(dx) > 4) {
        dragState.moved = true;
        stopDrift();
        track.classList.add("is-dragging");
      }
      if (dragState.moved) {
        track.scrollLeft = dragState.startScroll - dx;
      }
    });

    function endDrag(e) {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      if (dragState.moved) {
        track.classList.remove("is-dragging");
        updateReelUI();
      }
      dragState = null;
    }
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);

    // Pause/resume reel videos by viewport & respect manual control
    videos.forEach((video) => {
      video.muted = true;
      const markUserControlled = () => {
        video.dataset.userControlled = "true";
        stopDrift();
      };
      video.addEventListener("pointerdown", (e) => {
        if (isOverVideoControls(video, e)) markUserControlled();
      });
      video.addEventListener("click", (e) => {
        if (isOverVideoControls(video, e)) markUserControlled();
      });
      video.addEventListener("keydown", markUserControlled);
      if (reducedMotion.matches) {
        video.removeAttribute("autoplay");
        video.pause();
      }
    });

    if ("IntersectionObserver" in window) {
      const reelObserver = new IntersectionObserver(
        ([entry]) => {
          isVisible = entry.intersectionRatio >= 0.2;
          syncDrift();
        },
        { threshold: [0, 0.2, 0.5] }
      );
      reelObserver.observe(reel);

      const videoObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const video = entry.target;
            if (entry.isIntersecting) {
              if (!reducedMotion.matches && !video.dataset.userControlled) {
                video.play().catch(() => {});
              }
            } else if (!video.paused) {
              video.pause();
            }
          });
        },
        { root: track, threshold: 0.15 }
      );
      videos.forEach((video) => videoObserver.observe(video));
    }

    document.addEventListener("visibilitychange", syncDrift);
    if (reducedMotion.addEventListener) {
      reducedMotion.addEventListener("change", () => {
        if (reducedMotion.matches) {
          pauseDrift();
          videos.forEach((v) => v.pause());
        } else {
          syncDrift();
        }
      });
    }

    updateReelUI();
    syncDrift();
  }

  initHeroReel();

  // Deterministic scroll-position spy for sticky top navigation
  const nav = document.querySelector(".site-nav");
  const navLinks = Array.from(document.querySelectorAll(".nav-links a"));
  if (navLinks.length) {
    const linkedSections = navLinks
      .map((link) => document.querySelector(link.getAttribute("href")))
      .filter(Boolean);
    let spyRaf = 0;

    function updateActiveNav() {
      spyRaf = 0;
      const navH = nav ? nav.offsetHeight : 60;
      const triggerY = navH + 80;
      let activeId = "";

      if (window.scrollY < 100) {
        activeId = "";
      } else if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24) {
        activeId = linkedSections[linkedSections.length - 1].id;
      } else {
        for (const sec of linkedSections) {
          if (sec.getBoundingClientRect().top <= triggerY) {
            activeId = sec.id;
          }
        }
      }

      navLinks.forEach((link) => {
        const isActive = activeId !== "" && link.getAttribute("href") === `#${activeId}`;
        link.classList.toggle("is-active", isActive);
        if (isActive) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    }

    function scheduleNavUpdate() {
      if (!spyRaf) {
        spyRaf = requestAnimationFrame(updateActiveNav);
      }
    }

    window.addEventListener("scroll", scheduleNavUpdate, { passive: true });
    window.addEventListener("resize", scheduleNavUpdate);
    window.addEventListener("hashchange", scheduleNavUpdate);
    updateActiveNav();
  }

  // Copy BibTeX
  const copyBtn = document.getElementById("copy-bibtex");
  const bibtexText = document.getElementById("bibtex-code");
  if (copyBtn && bibtexText) {
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(bibtexText.textContent.trim());
        const original = copyBtn.textContent;
        copyBtn.textContent = "Copied";
        setTimeout(() => {
          copyBtn.textContent = original;
        }, 2000);
      } catch {
        copyBtn.textContent = "Select text to copy";
      }
    });
  }

  // Native interactive 3D point cloud viewer for Limitations (Pour stage)
  function initPourViewer() {
    const root = document.getElementById("pour-viewer");
    const data = window.POUR_CLOUD_DATA;
    if (!root || !data || !Array.isArray(data.frames) || !data.frames.length) return;

    const canvas = document.getElementById("pour-3d-canvas");
    const rgbPane = document.getElementById("pour-rgb-pane");
    const video = document.getElementById("pour-rgb-video");
    const slider = document.getElementById("pour-frame");
    const playBtn = document.getElementById("pour-play");
    const timeLabel = document.getElementById("pour-time");
    const penStat = document.getElementById("pour-pen-stat");
    const zoomInBtn = document.getElementById("pour-zoom-in");
    const zoomOutBtn = document.getElementById("pour-zoom-out");
    const resetBtn = document.getElementById("pour-reset");
    if (!canvas || !video || !slider || !playBtn) return;

    const ctx = canvas.getContext("2d");
    const { frames, fps, table, objectColors } = data;
    const actorWhite = "#ffffff";
    const actorColors = [actorWhite, "#ff85af", "#c7ed73", "#ff85af", "#c7ed73", actorWhite];
    const DEFAULT_FRAME = Math.min(40, frames.length - 1);

    function toDisplay(xyz) {
      const dx = xyz[0] - table.origin[0];
      const dy = xyz[1] - table.origin[1];
      const dz = xyz[2] - table.origin[2];
      return table.axes.map(([a, b, c]) => a * dx + b * dy + c * dz);
    }

    for (const [actor, zed, spheres] of frames) {
      for (const p of actor) p.splice(0, 3, ...toDisplay(p));
      for (const p of zed) p.splice(0, 3, ...toDisplay(p));
      for (const sp of spheres) sp.moving = toDisplay(sp.moving);
    }

    const center = [0.47, -0.03, 0.65];
    const DEFAULT_VIEW = { yaw: 0.105, pitch: 0.241, distance: 0.99, panX: 0, panY: 0 };
    const view = { ...DEFAULT_VIEW };

    let pending = false;
    let drag = null;
    let timer = null;
    let rvfcId = null;
    let videoFailed = false;

    function getIndex() {
      return Math.max(0, Math.min(frames.length - 1, Number(slider.value) || 0));
    }

    function updateReadout(index) {
      const [, , , penCount, glassTotal] = frames[index];
      if (penStat) {
        penStat.textContent = `${penCount} / ${glassTotal} penetrated`;
        penStat.classList.toggle("tag-fail", penCount > 0);
        penStat.classList.toggle("tag-id", penCount === 0);
      }
      if (rgbPane) {
        rgbPane.classList.toggle("is-penetrated", penCount > 0);
      }
      if (timeLabel) {
        timeLabel.textContent = `Frame ${index + 1} / ${frames.length} \u00b7 ${(index / fps).toFixed(1)} s`;
      }
    }

    function drawCloud() {
      pending = false;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.round(w * ratio);
      const ch = Math.round(h * ratio);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const sx = Math.sin(view.yaw), cx = Math.cos(view.yaw);
      const sy = Math.sin(view.pitch), cy = Math.cos(view.pitch);
      const focal = Math.min(w, h) * 1.15;

      function project([x, y, z]) {
        x -= center[0];
        y -= center[1];
        z -= center[2];
        const yawZ = sx * x + cx * z;
        const depth = view.distance + sy * y + cy * yawZ;
        if (depth < 0.04) return null;
        const scale = focal / depth;
        return [
          w * 0.5 + view.panX + (cx * x - sx * z) * scale,
          h * 0.52 + view.panY + (cy * y - sy * yawZ) * scale,
          depth,
        ];
      }

      function line(a, b) {
        if (!a || !b) return;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }

      ctx.strokeStyle = "rgba(130, 160, 190, 0.24)";
      ctx.lineWidth = 1;
      const [[x0, z0], [x1, z1]] = table.bounds;
      for (let i = Math.ceil(x0 * 20); i <= Math.floor(x1 * 20); i++) {
        line(project([i / 20, 0, z0]), project([i / 20, 0, z1]));
      }
      for (let i = Math.ceil(z0 * 20); i <= Math.floor(z1 * 20); i++) {
        line(project([x0, 0, i / 20]), project([x1, 0, i / 20]));
      }

      const index = getIndex();
      const [actor, zed, spheres, penCount] = frames[index];
      updateReadout(index);

      for (const sp of spheres) {
        ctx.strokeStyle = penCount > 0 ? "#ef4444" : "#647a90";
        ctx.lineWidth = penCount > 0 ? 1.5 : 1.1;
        for (let axis = 0; axis < 3; axis++) {
          ctx.beginPath();
          let start = true;
          for (let i = 0; i <= 72; i++) {
            const angle = (i * Math.PI) / 36;
            const pt = sp.moving.slice();
            pt[(axis + 1) % 3] += sp.radius * Math.cos(angle);
            pt[(axis + 2) % 3] += sp.radius * Math.sin(angle);
            const proj = project(pt);
            if (!proj) {
              start = true;
              continue;
            }
            if (start) ctx.moveTo(proj[0], proj[1]);
            else ctx.lineTo(proj[0], proj[1]);
            start = false;
          }
          ctx.stroke();
        }
      }

      const projectedPts = [];
      for (const p of zed) {
        const proj = project(p);
        if (!proj) continue;
        const obj = p[3];
        const isPen = p[4] === 1;
        projectedPts.push([proj[0], proj[1], proj[2], objectColors[obj] || "#8c8c8c", isPen ? 3.5 : 2.7]);
      }
      projectedPts.sort((a, b) => b[2] - a[2]);
      for (const [u, v, , color, sz] of projectedPts) {
        ctx.fillStyle = color;
        ctx.fillRect(u - sz * 0.5, v - sz * 0.5, sz, sz);
      }

      const markers = actor.map((p) => ({ id: p[3], pos: project(p) })).filter((m) => m.pos);
      const joints = new Map(markers.map((m) => [m.id, m.pos]));
      ctx.save();
      ctx.lineCap = "round";
      for (const [a, b] of [[0, 1], [0, 2], [1, 3], [2, 4]]) {
        ctx.strokeStyle = "#141e2b";
        ctx.lineWidth = 4.5;
        line(joints.get(a), joints.get(b));
        ctx.strokeStyle = a === 0 ? actorWhite : actorColors[b];
        ctx.lineWidth = a === 0 ? 2 : 2.8;
        line(joints.get(a), joints.get(b));
      }
      const r = 2.6;
      ctx.lineJoin = "round";
      ctx.lineWidth = 1.4;
      for (const { id, pos: [u, v] } of markers) {
        ctx.fillStyle = actorColors[id] || actorWhite;
        ctx.strokeStyle = "#141e2b";
        ctx.beginPath();
        if (id === 5) {
          ctx.moveTo(u, v - r);
          ctx.lineTo(u + r, v);
          ctx.lineTo(u, v + r);
          ctx.lineTo(u - r, v);
          ctx.closePath();
          ctx.strokeStyle = actorColors[id];
          ctx.stroke();
        } else {
          ctx.arc(u, v, r, 0, 2 * Math.PI);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    function schedule() {
      if (!pending) {
        pending = true;
        requestAnimationFrame(drawCloud);
      }
    }

    function seekVideoToFrame(idx) {
      if (videoFailed || !video.readyState) return;
      const t = (idx + 0.5) / fps;
      if (Math.abs(video.currentTime - t) > 0.04) {
        video.currentTime = t;
      }
    }

    function onVideoTime(mediaTime) {
      const idx = Math.max(0, Math.min(frames.length - 1, Math.floor(mediaTime * fps + 0.0001)));
      if (Number(slider.value) !== idx) {
        slider.value = String(idx);
      }
      schedule();
    }

    function onPresented(_, meta) {
      rvfcId = null;
      if (!video.paused && !video.seeking) {
        onVideoTime(meta.mediaTime);
      }
      if (!video.paused) {
        rvfcId = video.requestVideoFrameCallback(onPresented);
      }
    }

    function stopTimer() {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    }

    function pausePlayback() {
      stopTimer();
      if (!video.paused) video.pause();
      playBtn.textContent = "Play";
    }

    function startTimer() {
      stopTimer();
      playBtn.textContent = "Pause";
      timer = setInterval(() => {
        const next = (getIndex() + 1) % frames.length;
        slider.value = String(next);
        schedule();
      }, 1000 / fps);
    }

    function startPlayback() {
      if (!videoFailed) {
        if (getIndex() >= frames.length - 1) {
          slider.value = "0";
          video.currentTime = 0.05;
        }
        video.play().then(() => {
          playBtn.textContent = "Pause";
        }).catch(() => {
          startTimer();
        });
      } else {
        startTimer();
      }
    }

    video.addEventListener("loadeddata", () => {
      seekVideoToFrame(getIndex());
    });
    video.addEventListener("play", () => {
      stopTimer();
      playBtn.textContent = "Pause";
      if (video.requestVideoFrameCallback) {
        rvfcId = video.requestVideoFrameCallback(onPresented);
      }
    });
    video.addEventListener("pause", () => {
      if (rvfcId !== null && video.cancelVideoFrameCallback) {
        video.cancelVideoFrameCallback(rvfcId);
        rvfcId = null;
      }
      if (timer === null) playBtn.textContent = "Play";
    });
    video.addEventListener("timeupdate", () => {
      if (!video.requestVideoFrameCallback && !video.paused && !video.seeking) {
        onVideoTime(video.currentTime);
      }
    });
    video.addEventListener("error", () => {
      videoFailed = true;
    });

    function onScrub() {
      pausePlayback();
      seekVideoToFrame(getIndex());
      schedule();
    }
    slider.addEventListener("input", onScrub);
    slider.addEventListener("change", onScrub);

    playBtn.addEventListener("click", () => {
      if (playBtn.textContent === "Pause") pausePlayback();
      else startPlayback();
    });

    if (zoomInBtn) {
      zoomInBtn.addEventListener("click", () => {
        view.distance = Math.max(0.35, view.distance * 0.82);
        schedule();
      });
    }
    if (zoomOutBtn) {
      zoomOutBtn.addEventListener("click", () => {
        view.distance = Math.min(3.2, view.distance * 1.22);
        schedule();
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        Object.assign(view, DEFAULT_VIEW);
        schedule();
      });
    }

    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      drag = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
    });
    window.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      if (e.shiftKey) {
        view.panX += dx;
        view.panY += dy;
      } else {
        view.yaw -= dx * 0.009;
        view.pitch = Math.min(1.52, Math.max(-1.52, view.pitch + dy * 0.009));
      }
      schedule();
    });
    function stopDrag(e) {
      if (drag && e.pointerId === drag.id) drag = null;
    }
    window.addEventListener("pointerup", stopDrag);
    window.addEventListener("pointercancel", stopDrag);
    canvas.addEventListener("lostpointercapture", stopDrag);

    canvas.addEventListener(
      "wheel",
      (e) => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
        view.distance = Math.min(3.2, Math.max(0.35, view.distance * Math.exp(delta * 0.0012)));
        schedule();
      },
      { passive: false }
    );

    const VIDEO_URL = "static/videos/lim_pour_overlay.mp4";
    if (window.location.protocol.startsWith("http")) {
      fetch(VIDEO_URL)
        .then((res) => {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.blob();
        })
        .then((blob) => {
          video.src = URL.createObjectURL(blob);
        })
        .catch(() => {
          video.src = VIDEO_URL;
        });
    } else {
      video.src = VIDEO_URL;
    }

    if ("ResizeObserver" in window) {
      new ResizeObserver(schedule).observe(canvas);
    }
    window.addEventListener("resize", schedule);
    slider.value = String(DEFAULT_FRAME);
    schedule();
  }

  initPourViewer();
})();
