export function sendProblem(
  subject: string,
  sender: {
    connected: boolean;
    fromName: string;
    fromAddress: string;
    postalAddress: string;
  },
) {
  if (
    !sender.connected ||
    !sender.fromName ||
    !sender.fromAddress ||
    !sender.postalAddress
  )
    return "Say who your mail comes from first.";
  return subject.trim() ? null : "Write a subject first.";
}
