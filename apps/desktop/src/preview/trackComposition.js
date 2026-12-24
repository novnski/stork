(() => {
  const finish = () => {
    globalThis.__storkPreviewComposition?.resolve();
    delete globalThis.__storkPreviewComposition;
  };
  document.addEventListener(
    "compositionstart",
    () => {
      finish();
      globalThis.__storkPreviewComposition = Promise.withResolvers();
    },
    true,
  );
  document.addEventListener("compositionend", finish, true);
  document.addEventListener("blur", finish, true);
})();
