// Keep the original /Saves IndexedDB database for the first game. The
// sequel sees the same game-side paths through a separate IDBFS mount.
Module['preRun'] = Module['preRun'] || [];
Module['preRun'].push(function () {
  const mount = Module['gameId'] === 2 ? '/CannonFodder2Saves' : '/Saves';
  FS.mkdirTree(mount);
  FS.mount(IDBFS, {autoPersist: true}, mount);
  if (mount !== '/Saves') FS.symlink(mount, '/Saves');
  addRunDependency('cf-saves');
  FS.syncfs(true, function (error) {
    if (error) console.warn('Could not restore browser saves', error);
    removeRunDependency('cf-saves');
  });
});
