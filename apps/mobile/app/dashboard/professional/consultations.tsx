import { Redirect, useLocalSearchParams } from 'expo-router';

export default function ConsultationsRedirect() {
  const { requestId } = useLocalSearchParams<{ requestId?: string }>();
  return <Redirect href={{ pathname: '/dashboard/professional/requests', params: { section: 'consultations', ...(requestId ? { requestId } : {}) } }} />;
}
