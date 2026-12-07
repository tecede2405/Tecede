import "./style.scss";

function SupportPage() {
  return (
    <div className="support-page">
      <div className="support-container">
        <h1 className="support-title">
          Donate
        </h1>

        <p className="support-description">
          Server không tự chạy bằng cơm được, nếu thấy web xem mượt hãy mời ad một ly cà phê để tiếp 'nhiên liệu' giữ web sống khỏe nhé. Cảm ơn bạn nhiều!
        </p>

        <p className="support-description">
        <span className="support-bank">
            STK: 0779459442 MB Bank
        </span>{" "}
        hoặc quét mã bên dưới để donate.
        </p>

        <div className="support-image-wrapper">
          <img
            src="https://i.ibb.co/PRyPjQ8/IMG-0583.webp"
            alt="Donate QR"
            className="support-image"
          />
        </div>

        <div className="support-note">
          Nội dung chuyển khoản bao gồm biệt danh và nội dung donate sẽ được hiển thị sau vài giờ trên bảng donate trong tháng.
        </div>
      </div>
    </div>
  );
}

export default SupportPage;