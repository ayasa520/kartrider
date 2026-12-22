// The time-attack driver asks whether it is in a license mission or playing
// an uploaded AI run. The Toy only creates human solo races on static maps.
export function activeHazardTraps() {}
export function licenseItemsOf() {}
export function activeLicenseItems() {}
export function failLicenseCourseOut() { return false }
export function aiRaceOf() {}
export function aiRaceForLifecycle() {}
export function captureAIResult() { throw Error('AI uploads are not enabled') }
