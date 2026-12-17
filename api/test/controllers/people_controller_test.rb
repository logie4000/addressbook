require "test_helper"

class PeopleControllerTest < ActionDispatch::IntegrationTest
  setup do
    @address = Address.create!(street1: "1 Main St", city: "Springfield", state: "IL", zip: "62701")
    @person = Person.create!(firstName: "Ann", lastName: "Zeta", address_id: @address.id)
    @spouse = Person.create!(firstName: "Bob", lastName: "Zeta", address_id: @address.id, spouse_id: @person.id)
    @person.update_attributes!(spouse_id: @spouse.id)
    @child = Person.create!(firstName: "Cal", lastName: "Zeta", parent_id: @person.id)
    @address.update_attributes!(addressee_id: @person.id)
  end

  test "should get index sorted by last name with spouse and children" do
    Person.create!(firstName: "Al", lastName: "Alpha")

    get api_v1_people_url, as: :json
    assert_response :success

    body = response.parsed_body
    assert_equal "Alpha", body.first["lastName"]

    ann = body.find { |p| p["id"] == @person.id }
    assert_equal "Bob", ann.dig("spouse", "firstName")
    assert_equal [ "Cal" ], ann["children"].map { |c| c["firstName"] }
    assert_equal "1 Main St", ann.dig("address", "street1")
    assert_equal "Springfield", ann.dig("address", "city")
    assert_nil body.find { |p| p["firstName"] == "Al" }["address"]
  end

  test "should create person with nested address, spouse and children" do
    assert_difference("Person.count", 4) do
      assert_difference("Address.count", 1) do
        post api_v1_people_url, params: { person: {
          firstName: "Dee", lastName: "Delta",
          address_attributes: { street1: "7 Pine Rd", city: "Capital City" },
          spouse_attributes: { firstName: "Eve", lastName: "" },
          children_attributes: [
            { firstName: "Fay", lastName: "" },
            { firstName: Person.child_placeholder_value, lastName: "" },
            { firstName: "Gus", lastName: "Other" }
          ]
        } }, as: :json
      end
    end

    assert_response :created

    dee = Person.find(response.parsed_body["id"])
    assert_equal "7 Pine Rd", dee.address.street1
    assert_equal dee.id, dee.address.addressee_id
    assert_equal "Delta", dee.spouse.lastName
    assert_equal dee.address_id, dee.spouse.address_id
    assert_equal dee.id, dee.spouse.spouse_id
    assert_equal({ "Fay" => "Delta", "Gus" => "Other" }, dee.children.to_h { |c| [ c.firstName, c.lastName ] })
  end

  test "a new household shows up in the address list with its people" do
    post api_v1_people_url, params: { person: {
      firstName: "Dee", lastName: "Delta", suffix: "",
      address_attributes: { street1: "7 Pine Rd", city: "Capital City", state: "ST", zip: "12345" },
      spouse_attributes: { firstName: "Eve", lastName: "" },
      children_attributes: [ { firstName: "Fay", lastName: "" } ]
    } }, as: :json
    assert_response :created
    address_id = response.parsed_body["address_id"]
    assert address_id.present?

    get api_v1_address_url(address_id), as: :json
    assert_response :success
    body = response.parsed_body
    assert_equal "Dee", body.dig("addressee", "firstName")
    assert_equal "Eve", body.dig("addressee", "spouse", "firstName")
    assert_equal [ "Fay" ], body.dig("addressee", "children").map { |c| c["firstName"] }
  end

  test "creating a household with a bad last sent saves nothing" do
    assert_no_difference([ "Person.count", "Address.count" ]) do
      post api_v1_people_url, params: { person: {
        firstName: "Dee", lastName: "Delta",
        address_attributes: { street1: "7 Pine Rd", city: "Capital City", lastSent: "someday" }
      } }, as: :json
    end
    assert_response :unprocessable_content
  end

  test "should show person" do
    get api_v1_person_url(@person), as: :json
    assert_response :success

    body = response.parsed_body
    assert_equal "Ann", body["firstName"]
    assert_equal "Bob", body.dig("spouse", "firstName")
    assert_equal [ "Cal" ], body["children"].map { |c| c["firstName"] }
    assert_equal "1 Main St", body.dig("address", "street1")
  end

  test "showing a child shows the parent's household" do
    get api_v1_person_url(@child), as: :json
    assert_response :success
    assert_equal @person.id, response.parsed_body["id"]
  end

  test "should show a person with no spouse or address" do
    loner = Person.create!(firstName: "Lou", lastName: "Solo")

    get api_v1_person_url(loner), as: :json
    assert_response :success

    body = response.parsed_body
    assert_nil body["spouse"]
    assert_nil body["address"]
    assert_equal [], body["children"]
  end

  test "should update person and keep spouse at the same address" do
    patch api_v1_person_url(@person), params: { person: {
      firstName: "Anne",
      address_attributes: { id: @address.id, city: "Ogdenville" }
    } }, as: :json
    assert_response :success

    assert_equal "Anne", Person.find(@person.id).firstName
    assert_equal "Ogdenville", Address.find(@address.id).city
    assert_equal @address.id, Person.find(@spouse.id).address_id
  end

  test "should remove a child through nested attributes" do
    patch api_v1_person_url(@person), params: { person: {
      children_attributes: [ { id: @child.id, _destroy: "1" } ]
    } }, as: :json
    assert_response :success

    assert_empty Person.find(@person.id).children
  end

  test "should save a household edit from the panel form" do
    patch api_v1_person_url(@person), params: { person: {
      firstName: "Ann", lastName: "Zeta", suffix: "",
      spouse_attributes: { id: @spouse.id, _destroy: "1" },
      children_attributes: [
        { id: @child.id, firstName: "Calvin", lastName: "Zeta" },
        { firstName: "Dee", lastName: "Zeta" }
      ]
    } }, as: :json
    assert_response :success

    person = Person.find(@person.id)
    assert_nil person.spouse_id
    assert_nil Person.find(@spouse.id, raise_error: false)
    assert_equal %w[ Calvin Dee ], person.children.map(&:firstName).sort
  end

  test "should save the address and household together, as the address form does" do
    patch api_v1_person_url(@person), params: { person: {
      firstName: "Ann", lastName: "Zeta", suffix: "",
      spouse_attributes: { id: @spouse.id, firstName: "Robert", lastName: "Zeta" },
      children_attributes: [ { id: @child.id, firstName: "Cal", lastName: "Zeta" } ],
      address_attributes: { id: @address.id, street1: "2 Main St", comments: "New gate code", lastSent: "2026" }
    } }, as: :json
    assert_response :success

    address = Address.find(@address.id)
    assert_equal "2 Main St", address.street1
    assert_equal "New gate code", address.comments
    assert_equal Date.new(2026, 12, 21), address.lastSent
    assert_equal "Robert", Person.find(@spouse.id).firstName
  end

  test "should add a spouse at the same address" do
    @person.update_attributes!(spouse_id: nil)
    @spouse.destroy

    patch api_v1_person_url(@person), params: { person: {
      spouse_attributes: { firstName: "Bea", lastName: "Zeta" }
    } }, as: :json
    assert_response :success

    spouse = Person.find(@person.id).spouse
    assert_equal "Bea", spouse.firstName
    assert_equal @person.id, spouse.spouse_id
    assert_equal @address.id, spouse.address_id
  end

  test "should destroy person" do
    assert_difference("Person.count", -1) do
      delete api_v1_person_url(@spouse), as: :json
    end

    assert_response :no_content
  end

  test "deleting a child deletes only that child" do
    assert_difference("Person.count", -1) do
      delete api_v1_person_url(@child), as: :json
    end

    assert_response :no_content
    assert_nil Person.find(@child.id, raise_error: false)
    assert Person.find(@person.id, raise_error: false)
  end

  test "updating a spouse changes only the spouse" do
    patch api_v1_person_url(@spouse), params: { person: { firstName: "Robert" } }, as: :json
    assert_response :success

    assert_equal "Robert", Person.find(@spouse.id).firstName
    assert_equal "Ann", Person.find(@person.id).firstName
  end

  # --- Nested records must belong to the household --------------------------

  test "nested children can't reach someone outside the household" do
    stranger = Person.create!(firstName: "Zed", lastName: "Other")

    patch api_v1_person_url(@person), params: { person: {
      children_attributes: [ { id: stranger.id, _destroy: "1" } ]
    } }, as: :json
    assert_response :not_found

    assert Person.find(stranger.id, raise_error: false)
  end

  test "a nested address must be the person's own" do
    other = Address.create!(street1: "9 Far Lane")

    patch api_v1_person_url(@person), params: { person: {
      address_attributes: { id: other.id, _destroy: "1" }
    } }, as: :json
    assert_response :not_found

    assert Address.find(other.id, raise_error: false)
  end

  test "a nested spouse must be the person's own" do
    stranger = Person.create!(firstName: "Zed", lastName: "Other")

    patch api_v1_person_url(@person), params: { person: {
      spouse_attributes: { id: stranger.id, firstName: "Changed" }
    } }, as: :json
    assert_response :not_found

    assert_equal "Zed", Person.find(stranger.id).firstName
  end

  test "the spouse's children can be edited through the household head" do
    @child.update_attributes!(parent_id: @spouse.id)

    patch api_v1_person_url(@person), params: { person: {
      children_attributes: [ { id: @child.id, firstName: "Calvin", lastName: "Zeta" } ]
    } }, as: :json
    assert_response :success

    assert_equal "Calvin", Person.find(@child.id).firstName
  end

  # --- Size limits -----------------------------------------------------------

  test "refuses more than the maximum number of children" do
    children = Array.new(Person::MAX_CHILDREN + 1) { |i| { firstName: "Kid #{i}", lastName: "Zeta" } }

    assert_no_difference("Person.count") do
      patch api_v1_person_url(@person), params: { person: { children_attributes: children } }, as: :json
    end

    assert_response :unprocessable_content
    assert_includes response.parsed_body.keys, "children"
  end

  test "refuses an overlong name" do
    patch api_v1_person_url(@person), params: { person: { firstName: "A" * 101 } }, as: :json

    assert_response :unprocessable_content
    assert_equal "Ann", Person.find(@person.id).firstName
  end

  test "refuses overlong address comments" do
    patch api_v1_person_url(@person), params: { person: {
      address_attributes: { id: @address.id, comments: "x" * 5001 }
    } }, as: :json

    assert_response :unprocessable_content
    assert_nil Address.find(@address.id).comments
  end

  # --- Last sent through the household form (nested address) --------------

  test "should create a person with a nested address and a blank last sent" do
    post api_v1_people_url, params: { person: {
      firstName: "Dee", lastName: "Delta",
      address_attributes: { street1: "7 Pine Rd", city: "Capital City", lastSent: "" }
    } }, as: :json

    assert_response :created
    assert_nil Person.find(response.parsed_body["id"]).address.lastSent
  end

  test "should clear last sent through the household form" do
    @address.update_attributes!(lastSent: "2024")

    patch api_v1_person_url(@person), params: { person: {
      firstName: "Ann", address_attributes: { id: @address.id, street1: "1 Main St", lastSent: "" }
    } }, as: :json

    assert_response :success
    assert_nil Address.find(@address.id).lastSent
  end

  test "should reject a bad last sent in the household form without saving anything" do
    patch api_v1_person_url(@person), params: { person: {
      firstName: "Annie", address_attributes: { id: @address.id, street1: "2 Main St", lastSent: "soon" }
    } }, as: :json

    assert_response :unprocessable_content
    assert_includes response.parsed_body["address.lastSent"].join, "is not a date"
    assert_equal "Ann", Person.find(@person.id).firstName
    assert_equal "1 Main St", Address.find(@address.id).street1
  end
end
