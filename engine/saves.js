// Load this site's previous game saves before Open Fodder scans for campaigns.
Module['preRun'] = Module['preRun'] || [];
Module['preRun'].push(function () {
  FS.mkdirTree('/Saves');
  FS.mount(IDBFS, {autoPersist: true}, '/Saves');
  addRunDependency('cf1-saves');
  FS.syncfs(true, function (error) {
    if (error) console.warn('Could not restore browser saves', error);
    removeRunDependency('cf1-saves');
  });
});
