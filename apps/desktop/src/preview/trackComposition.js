(() => {
  const finish = () => {
    globalThis.__acvilaPreviewComposition?.resolve();
    delete globalThis.__acvilaPreviewComposition;
  };
  document.addEventListener(
    "compositionstart",
    () => {
      finish();
      globalThis.__acvilaPreviewComposition = Promise.withResolvers();
    },
    true,
  );
  document.addEventListener("compositionend", finish, true);
  document.addEventListener("blur", finish, true);
})();
