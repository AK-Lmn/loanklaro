import { Site } from '../components/Site'
import { requestLang } from './request-lang'

export default async function Home() {
  return <Site firstLang={await requestLang()} />
}
