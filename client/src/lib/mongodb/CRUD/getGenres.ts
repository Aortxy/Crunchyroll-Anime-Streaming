import connectToDb from "../connectToDb";
import { getLocalGenres, isLocalData } from "@/lib/local-data";

export default async function getGenres() {
  if (isLocalData()) return getLocalGenres();

  const { db } = await connectToDb();

  const genresArray = await db
    .collection("Genres")
    .find({})
    .sort({ title: 1 })
    .toArray();

  return genresArray.map((genre) => ({
    id: genre._id.toString(),
    title: genre.title,
  }));
}
