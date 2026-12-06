const AniPmPlayer: React.FC<{
  embedUrl: string;
  title: string;
}> = ({ embedUrl, title }) => {
  return (
    <div className="relative aspect-video w-full bg-black">
      <iframe
        src={embedUrl}
        title={title}
        className="size-full"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media; screen-wake-lock"
        allowFullScreen
        referrerPolicy="origin"
      />
    </div>
  );
};

export default AniPmPlayer;
