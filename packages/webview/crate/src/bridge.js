// Injected into every page before any page script runs.
//
// Bound functions call into the host with `window.ipc.postMessage` and wait
// for the host to settle them via `window.__rwv.reply(id, status, result)`.
(function () {
  if (window.__rwv) return;

  var pending = new Map();
  var seq = 0;

  function nextId() {
    seq += 1;
    return seq.toString(36) + "." + Math.random().toString(36).slice(2);
  }

  window.__rwv = {
    call: function (name, args) {
      var id = nextId();
      return new Promise(function (resolve, reject) {
        pending.set(id, { resolve: resolve, reject: reject });
        window.ipc.postMessage(
          JSON.stringify({ id: id, name: name, args: args })
        );
      });
    },

    reply: function (id, status, result) {
      var call = pending.get(id);
      if (!call) return;
      pending.delete(id);
      if (status === 0) call.resolve(result);
      else call.reject(result);
    },

    bind: function (name) {
      window[name] = function () {
        return window.__rwv.call(name, Array.prototype.slice.call(arguments));
      };
    },

    unbind: function (name) {
      delete window[name];
    }
  };
})();
