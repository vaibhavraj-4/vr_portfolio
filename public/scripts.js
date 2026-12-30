/* ============================================================================
   scripts.js
   Small, dependency-free behaviour for the portfolio page:
     1. Theme switch (white palette by default, midnight navy on request)
     2. Menu on narrow screens
     3. Highlight of the section currently on screen
     4. Rotating line under the name
     5. Image viewer
     6. Hiding images that fail to load
   The page works without this file: the menu opens natively, the last hero
   line is shown as plain text, and images open as files.
   ============================================================================ */

(function () {
  "use strict";

  var doc = document;
  var WIDE_SCREEN = "(min-width: 54em)"; // keep in step with global.css
  var STORAGE_KEY = "color-scheme"; // also read by the inline script in BaseLayout.astro

  function ready(fn) {
    if (doc.readyState !== "loading") fn();
    else doc.addEventListener("DOMContentLoaded", fn);
  }

  function onChange(mediaQuery, fn) {
    if (mediaQuery.addEventListener) mediaQuery.addEventListener("change", fn);
    else if (mediaQuery.addListener) mediaQuery.addListener(fn);
  }

  ready(function () {
    initTheme();
    initMenu();
    initCurrentSection();
    initTypedLine();
    initViewer();
    initBrokenImages();
    consoleSignature();
  });

  /* --------------------------------------------------------------------------
     1. Theme switch
     The <meta name="color-scheme"> tag is the single source of truth and
     global.css keys the navy theme off its value. Choosing navy stores "dark";
     going back to white removes the stored value.
     -------------------------------------------------------------------------- */
  function initTheme() {
    var toggle = doc.querySelector("[data-theme-toggle]");
    var schemeMeta = doc.querySelector('meta[name="color-scheme"]');
    var themeColorMeta = doc.querySelector('meta[name="theme-color"]');
    if (!toggle || !schemeMeta) return;

    // The navy theme is selected in CSS with :has(). Without it there is nothing to switch.
    var canSwitch = window.CSS && CSS.supports && CSS.supports("selector(:has(*))");
    if (!canSwitch) return;

    function storedScheme() {
      try {
        return localStorage.getItem(STORAGE_KEY);
      } catch (e) {
        return null;
      }
    }

    function apply(scheme) {
      var dark = scheme === "dark";
      schemeMeta.content = dark ? "dark" : "light";
      if (themeColorMeta) themeColorMeta.content = dark ? "#0B132B" : "#F8FAFC";
    }

    toggle.hidden = false;

    toggle.addEventListener("click", function () {
      var next = schemeMeta.content === "dark" ? "light" : "dark";
      apply(next); // applied first, so it still works if storage is blocked
      try {
        if (next === "dark") localStorage.setItem(STORAGE_KEY, "dark");
        else localStorage.removeItem(STORAGE_KEY);
      } catch (e) {}
    });

    // Keep other open tabs of the site in step
    window.addEventListener("storage", function (event) {
      if (event.key === STORAGE_KEY || event.key === null) {
        apply(storedScheme() === "dark" ? "dark" : "light");
      }
    });
  }

  /* --------------------------------------------------------------------------
     2. Menu
     One list serves both layouts. On narrow screens it is a native popover
     opened by the Menu button; on wide screens it is laid out inline, so the
     popover attribute is removed there.
     -------------------------------------------------------------------------- */
  function initMenu() {
    var menu = doc.getElementById("site-menu");
    var button = doc.querySelector(".menu-button");
    if (!menu || !button) return;

    var wide = window.matchMedia(WIDE_SCREEN);
    var hasPopover = Object.prototype.hasOwnProperty.call(HTMLElement.prototype, "popover");

    function isOpen() {
      if (hasPopover) return menu.hasAttribute("popover") && menu.matches(":popover-open");
      return menu.classList.contains("is-open");
    }

    function close() {
      if (!isOpen()) return;
      if (hasPopover) {
        menu.hidePopover();
      } else {
        menu.classList.remove("is-open");
        button.setAttribute("aria-expanded", "false");
      }
    }

    function syncLayout() {
      if (wide.matches) {
        close();
        menu.removeAttribute("popover");
      } else {
        menu.setAttribute("popover", "auto");
      }
    }

    syncLayout();
    onChange(wide, syncLayout);

    // Following a link in the open menu closes it
    menu.addEventListener("click", function (event) {
      if (event.target.closest && event.target.closest("a")) close();
    });

    // Browsers without the Popover API: open and close the panel by hand
    if (!hasPopover) {
      button.setAttribute("aria-expanded", "false");
      button.addEventListener("click", function () {
        var open = menu.classList.toggle("is-open");
        button.setAttribute("aria-expanded", String(open));
      });
      doc.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && isOpen()) {
          close();
          button.focus();
        }
      });
      doc.addEventListener("click", function (event) {
        if (isOpen() && !menu.contains(event.target) && !button.contains(event.target)) close();
      });
    }
  }

  /* --------------------------------------------------------------------------
     3. Current section
     Where the browser supports scroll-target-group, CSS highlights the link
     (:target-current) and this only mirrors it to aria-current. Elsewhere an
     IntersectionObserver does both.
     -------------------------------------------------------------------------- */
  function initCurrentSection() {
    var menu = doc.getElementById("site-menu");
    if (!menu) return;
    var links = Array.prototype.slice.call(menu.querySelectorAll('a[href^="#"]'));
    if (!links.length) return;

    function announce(current) {
      links.forEach(function (link) {
        if (link === current) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      });
    }

    var native = window.CSS && CSS.supports && CSS.supports("scroll-target-group: auto");
    if (native) {
      var sync = function () {
        announce(menu.querySelector("a:target-current"));
      };
      sync();
      doc.addEventListener("scrollend", sync);
      return;
    }

    if (!("IntersectionObserver" in window)) return;

    var linkById = {};
    links.forEach(function (link) {
      linkById[link.getAttribute("href").slice(1)] = link;
    });

    // A section counts as current while it crosses the middle of the viewport
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var current = linkById[entry.target.id] || null;
          links.forEach(function (link) {
            link.classList.toggle("target-current", link === current);
          });
          announce(current);
        });
      },
      { rootMargin: "-50% 0px -50% 0px", threshold: 0 }
    );

    doc.querySelectorAll("main section[id]").forEach(function (section) {
      observer.observe(section);
    });
  }

  /* --------------------------------------------------------------------------
     4. Rotating line under the name
     Types through the phrases from the About content, removing only as much
     of a phrase as differs from the next one. Pauses while the hero is off
     screen or the tab is hidden, and does not run under reduced motion.
     -------------------------------------------------------------------------- */
  function initTypedLine() {
    var host = doc.querySelector("[data-typed]");
    var target = host && host.querySelector(".typed-text");
    if (!host || !target) return;

    var phrases;
    try {
      phrases = JSON.parse(host.getAttribute("data-typed"));
    } catch (e) {
      return;
    }
    if (!Array.isArray(phrases) || phrases.length < 2) return;

    // Arrays of characters, so accented letters and emoji are never cut in half
    var lines = phrases.map(function (phrase) {
      return Array.from(String(phrase));
    });

    var TYPE_MS = 48;
    var DELETE_MS = 24;
    var HOLD_MS = 2600;
    var GAP_MS = 420;

    var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    var index = lines.length - 1; // the phrase already printed in the page
    var shown = lines[index].slice();
    var deleting = false;
    var timer = null;
    var running = false;
    var onScreen = true;

    function render() {
      target.textContent = shown.join("");
    }

    function startsWith(line, prefix) {
      if (prefix.length > line.length) return false;
      for (var i = 0; i < prefix.length; i++) {
        if (line[i] !== prefix[i]) return false;
      }
      return true;
    }

    function step() {
      if (!running) return;
      var line = lines[index];
      var next = lines[(index + 1) % lines.length];

      if (!deleting) {
        if (shown.length === line.length) {
          deleting = true;
          timer = setTimeout(step, HOLD_MS);
          return;
        }
        shown.push(line[shown.length]);
        render();
        timer = setTimeout(step, TYPE_MS);
        return;
      }

      // Stop deleting as soon as what is left also begins the next phrase
      if (startsWith(next, shown)) {
        deleting = false;
        index = (index + 1) % lines.length;
        timer = setTimeout(step, GAP_MS);
        return;
      }
      shown.pop();
      render();
      timer = setTimeout(step, DELETE_MS);
    }

    function start() {
      if (running || reducedMotion.matches || !onScreen || doc.hidden) return;
      running = true;
      host.classList.add("is-typing");
      timer = setTimeout(step, deleting ? DELETE_MS : TYPE_MS);
    }

    function stop() {
      running = false;
      clearTimeout(timer);
    }

    function rest() {
      // Reduced motion: show the last phrase as plain text
      stop();
      index = lines.length - 1;
      shown = lines[index].slice();
      deleting = false;
      render();
      host.classList.remove("is-typing");
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        onScreen = entries[entries.length - 1].isIntersecting;
        if (onScreen) start();
        else stop();
      }).observe(host);
    }

    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden) stop();
      else start();
    });

    onChange(reducedMotion, function () {
      if (reducedMotion.matches) rest();
      else start();
    });

    start();
  }

  /* --------------------------------------------------------------------------
     5. Image viewer
     Links marked data-zoom open their image in the <dialog id="lightbox">.
     The browser handles focus, Esc and returning focus to the link.
     -------------------------------------------------------------------------- */
  function initViewer() {
    var dialog = doc.getElementById("lightbox");
    if (!dialog || typeof dialog.showModal !== "function") return; // links open the file instead

    var image = dialog.querySelector(".lightbox-image");
    var caption = dialog.querySelector(".lightbox-caption");
    var placeholder = image.getAttribute("src"); // 1x1 transparent image from the markup

    doc.addEventListener("click", function (event) {
      // Leave modified clicks alone so "open in new tab" still works
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      var link = event.target.closest && event.target.closest("a[data-zoom]");
      if (!link) return;
      event.preventDefault();

      var thumbnail = link.querySelector("img");
      image.alt = thumbnail ? thumbnail.alt : "";
      image.src = link.href;
      caption.textContent = link.getAttribute("data-caption") || "";
      dialog.showModal();
    });

    dialog.addEventListener("close", function () {
      image.src = placeholder;
      image.alt = "";
      caption.textContent = "";
    });

    // closedby="any" lets a click outside the picture close the viewer.
    // Where the attribute is not supported yet, do the same by hand.
    dialog.setAttribute("closedby", "any");
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      dialog.addEventListener("click", function (event) {
        if (event.target !== dialog) return;
        var box = dialog.getBoundingClientRect();
        var inside =
          box.top <= event.clientY &&
          event.clientY <= box.bottom &&
          box.left <= event.clientX &&
          event.clientX <= box.right;
        if (!inside) dialog.close();
      });
    }
  }

  /* --------------------------------------------------------------------------
     6. Images that fail to load are hidden rather than shown as broken icons
     -------------------------------------------------------------------------- */
  function initBrokenImages() {
    doc.addEventListener(
      "error",
      function (event) {
        var element = event.target;
        if (!element || element.tagName !== "IMG") return;
        if (element.classList.contains("lightbox-image")) return;
        element.classList.add("is-broken");
        // A thumbnail link with nothing in it would leave an empty frame
        var frame = element.closest && element.closest(".zoom");
        if (frame) frame.classList.add("is-broken");
      },
      true
    );
  }

  function consoleSignature() {
    if (!window.console || !console.log) return;
    console.log(
      "%c Vaibhav Raj — AI/ML Engineer ",
      "background: #0B132B; color: #F8FAFC; padding: 6px 12px; font-size: 14px;"
    );
    console.log(
      "%c Like what you see? Let's talk → vaibhavraj4149@gmail.com ",
      "color: #047857; font-size: 12px;"
    );
  }
})();
