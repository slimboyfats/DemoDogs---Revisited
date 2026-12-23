/** Give a friend a link by whatever the phone has for that, or have it copied where it has nothing.
 * Gives back what there is to say about it, in a word or two. */
export async function invites(link: string): Promise<string> {
  const { share } = navigator as Partial<Navigator>;
  if (share)
    try {
      await share.call(navigator, { title: 'DEMODOGS', text: 'Smash me if you can!', url: link });
      return '';
    } catch (e) {
      // they thought better of it
      if (e instanceof DOMException && e.name === 'AbortError') return '';
    }
  try {
    await navigator.clipboard.writeText(link);
    return 'LINK COPIED';
  } catch {
    return 'COPY THE ADDRESS';
  }
}
