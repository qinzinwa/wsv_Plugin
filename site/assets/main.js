// 官网交互：首屏入场、复制按钮、安装方式选项卡、移动端菜单
(function () {
  var body = document.body;

  function ready() {
    requestAnimationFrame(function () {
      body.classList.add("is-ready");
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ready);
  } else {
    ready();
  }

  // 复制命令行
  document.querySelectorAll(".copy").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var text = btn.getAttribute("data-copy") || "";
      var done = function () {
        var old = btn.textContent;
        btn.textContent = "已复制";
        setTimeout(function () {
          btn.textContent = old;
        }, 1500);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, done);
      } else {
        var ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand("copy");
        } catch (e) {
          /* 复制失败就保持原样 */
        }
        document.body.removeChild(ta);
        done();
      }
    });
  });

  // 安装方式选项卡
  var tabs = document.querySelectorAll(".tab");
  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      var name = tab.getAttribute("data-tab");
      tabs.forEach(function (t) { t.classList.toggle("is-on", t === tab); });
      document.querySelectorAll(".tabpanel").forEach(function (p) {
        p.classList.toggle("is-on", p.getAttribute("data-panel") === name);
      });
    });
  });

  // 移动端菜单
  var burger = document.getElementById("burger");
  var nav = document.getElementById("nav");
  if (burger && nav) {
    burger.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        nav.classList.remove("is-open");
        burger.setAttribute("aria-expanded", "false");
      });
    });
  }

  // 滚动叙事：步骤进入视口时点亮对应的代码行
  var steps = Array.prototype.slice.call(document.querySelectorAll(".story-step"));
  var lines = Array.prototype.slice.call(document.querySelectorAll(".story .ed-line"));
  var caption = document.getElementById("storyCaption");
  if (steps.length && lines.length) {
    var captions = [
      "① 折叠箭头落在块尾：包 / 类 / 方法 各自成块",
      "② 类型写在定义旁边，不必悬停",
      "③ 折叠与缩进都按结构走",
      "④ 签名帮助、重命名都看得懂上下文"
    ];
    function apply(step) {
      var n = step.getAttribute("data-step");
      steps.forEach(function (s) { s.classList.toggle("is-on", s === step); });
      lines.forEach(function (l) {
        var hit = l.getAttribute("data-step") === n;
        l.classList.toggle("is-lit", hit);
        l.classList.toggle("is-dim", !hit);
      });
      if (caption) {
        var idx = steps.indexOf(step);
        caption.textContent = captions[idx] || caption.textContent;
      }
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) apply(e.target);
      });
    }, { rootMargin: "-45% 0px -45% 0px", threshold: 0 });
    steps.forEach(function (s) { io.observe(s); });
    apply(steps[0]);
  }

  // 长命令折叠：默认压成一行，展开看全文
  document.querySelectorAll(".fold-toggle").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var code = btn.parentNode.querySelector("pre");
      if (!code) return;
      var folded = code.classList.toggle("is-folded");
      btn.textContent = folded ? "展开完整命令" : "收起";
    });
  });
})();