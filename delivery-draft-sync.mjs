// Compare canonical validated settings; a saved browser draft is never implicitly replaced.
export function shouldLoadSavedCopy({current,baseline,source,remote,busy=false}) {
 return !busy && current!==null && (current===remote || (source!=='local' && current===baseline));
}
export function shouldAdoptWrite({current,submitted,busy=false}) {
 return !busy && current!==null && current===submitted;
}
