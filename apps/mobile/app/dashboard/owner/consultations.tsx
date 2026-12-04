import { Redirect, useLocalSearchParams } from 'expo-router';

export default function ConsultationsRedirect() {
  const { requestId } = useLocalSearchParams<{ requestId?: string }>();
  return <Redirect href={{ pathname: '/dashboard/owner/requests', params: { section: 'consultations', ...(requestId ? { requestId } : {}) } }} />;
}
