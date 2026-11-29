export default function TakeExamLoading() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <header className="border-b border-gray-200 bg-white h-16 px-6 flex items-center justify-between">
        <div className="h-8 w-36 bg-gray-100 rounded-lg" />
        <div className="h-8 w-28 bg-slate-100 rounded-lg" />
      </header>
      <div className="flex-1 max-w-7xl mx-auto w-full p-6 grid lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 h-96 rounded-xl border border-gray-200 bg-white p-6" />
        <div className="h-72 rounded-xl border border-gray-200 bg-white p-4" />
      </div>
    </div>
  );
}
