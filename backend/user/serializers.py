from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.utils.http import urlsafe_base64_decode
from rest_framework import serializers

from .models import User


class BaseUserSerializer(serializers.ModelSerializer):
    def validate_email(self, value):
        others = User.objects.filter(email__iexact=value)
        if self.instance:
            others = others.exclude(pk=self.instance.pk)
        if value and others.exists():
            raise serializers.ValidationError("Этот email уже используется.")
        return value


class RegisterSerializer(BaseUserSerializer):
    email = serializers.EmailField(required=True)
    password = serializers.CharField(write_only=True, validators=[validate_password])

    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "password")

    def create(self, validated_data):
        return User.objects.create_user(**validated_data)


class ProfileSerializer(BaseUserSerializer):
    """Свой профиль: роль и отдел менять нельзя."""
    department_name = serializers.StringRelatedField(source="department")

    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name",
                  "phone", "position", "role", "department", "department_name")
        read_only_fields = ("username", "position", "role", "department")


class UserSerializer(BaseUserSerializer):
    """Управление сотрудниками (администратор)."""
    password = serializers.CharField(write_only=True, required=False, validators=[validate_password])

    class Meta:
        model = User
        fields = ("id", "username", "password", "email", "first_name", "last_name",
                  "phone", "position", "role", "department", "is_active")

    def validate(self, attrs):
        request = self.context.get("request")
        if request and self.instance == request.user and (
                attrs.get("role", self.instance.role) != self.instance.role
                or attrs.get("is_active") is False):
            raise serializers.ValidationError("Нельзя отключить себя или изменить свою роль.")
        if not self.instance and not attrs.get("password"):
            raise serializers.ValidationError({"password": "Обязательное поле."})
        return attrs

    def create(self, validated_data):
        return User.objects.create_user(**validated_data)

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        if password:
            instance.set_password(password)
        return super().update(instance, validated_data)


class PasswordResetSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField()

    def validate(self, attrs):
        try:
            user = User.objects.get(pk=urlsafe_base64_decode(attrs["uid"]).decode(), is_active=True)
        except (ValueError, OverflowError, User.DoesNotExist):
            user = None
        if not user or not default_token_generator.check_token(user, attrs["token"]):
            raise serializers.ValidationError("Код восстановления недействителен.")
        validate_password(attrs["new_password"], user)
        attrs["user"] = user
        return attrs
