import {uploadProfileAvatar} from '@/client/bangji'

export async function uploadAvatar(tempFilePath: string): Promise<string | null> {
  return (await uploadProfileAvatar(tempFilePath)).avatarUrl
}
