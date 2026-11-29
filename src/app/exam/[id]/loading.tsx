export default function StudentExamLoading() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <header className="border-b border-gray-200 bg-white py-4 px-6">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="h-9 w-36 bg-gray-100 rounded-lg" />
          <div className="h-6 w-32 bg-orange-50 border border-orange-200 rounded-full" />
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto w-full px-6 py-10 flex flex-col justify-center">
        <div className="rounded-xl border border-gray-200 bg-white p-6 sm:p-8 space-y-5 shadow-sm">
          <div className="h-8 w-3/4 bg-gray-200 rounded-md" />
          <div className="h-4 w-full bg-gray-100 rounded" />
          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-gray-200">
            <div className="h-16 bg-gray-50 rounded-lg border border-gray-200" />
            <div className="h-16 bg-gray-50 rounded-lg border border-gray-200" />
            <div className="h-16 bg-gray-50 rounded-lg border border-gray-200" />
          </div>
          <div className="h-32 bg-blue-50/40 rounded-lg border border-blue-100" />
        </div>
      </main>
    </div>
  );
}
