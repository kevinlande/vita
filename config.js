// The OAuth client ID of the "LibLande" Google Cloud project (Vita shares it; see
// SETUP.md). It isn't secret: Google only accepts it from the origins listed there.
window.VITA_CONFIG = {
  clientId: '789682218462-98mjugngb46ttd01ucp9dcj71ufspjgn.apps.googleusercontent.com',
  // Google's picker key (Linden's, kept out of git in bibdesk-web/pages/picker-key.txt);
  // tools/publish.sh puts it in the published copy.
  pickerKey: 'AIzaSyCJ4i0w4SpEo6DS9Y9OjMUWgPYzeUIIg7g',
  // The key of Vita's own Dropbox app ("App folder" access). Not secret. Empty: no Dropbox.
  dropboxKey: '5z4ssuekxeainxz',
  // What that app is called: Dropbox names its folder (Apps › …) after it.
  dropboxFolder: 'Vita CV',
  // false: offered only in a browser that has opened Vita with ?dropbox. true: offered to everyone.
  dropboxOpen: false,
};
